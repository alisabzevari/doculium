import { Settings } from '../db/settings.ts';
import type { AppSettings, AIProviderConfig } from '../db/settings.ts';
import { initTurso, isTursoConnected, getLastError, getClient } from '../db/turso-sync.ts';
import type { TursoClient } from '../db/turso.ts';
import { DocumentRepository } from '../db/document-repository.ts';
import { ActionItemRepository } from '../db/action-item-repository.ts';
import { CategoryRepository } from '../db/category-repository.ts';
import { AnalysisJobRepository } from '../db/analysis-job-repository.ts';
import { ChatMessageRepository } from '../db/chat-message-repository.ts';
import { AppSettingsRepository } from '../db/app-settings-repository.ts';
import type { LanguageModel } from 'ai';
import { getModel, resetModel, testAIConnection } from '../ai/provider.ts';
import { DocumentChat } from './ai/document-chat.ts';
import { documentContentText } from './ai/document-content.ts';
import { Converter } from './ai/converter.ts';
import { Analyzer } from './ai/analyzer.ts';
import { processQueue } from '../services/analysis-queue.ts';
import type { AnalysisQueueDeps, QueueCallback } from '../services/analysis-queue.ts';
import { scanAndImport, scanAndImportRoot } from '../services/bulk-import.ts';
import type { BulkImportDeps, ScanProgress } from '../services/bulk-import.ts';
import {
  getStorageProvider,
  getStorageConfig,
  saveStorageConfig,
  updateStorageConfig,
  resetStorageProvider,
  recreateStorageProvider,
} from '../services/storage/registry.ts';
import { DropboxStorageProvider } from '../services/storage/dropbox.ts';
import { LocalStorageProvider } from '../services/storage/local.ts';
import { isSupportedFileType, inferType, readFileAsText, computeFileHash } from '../services/storage/utils.ts';
import { brandId } from './model/id.ts';
import { brandMarkdown } from './model/markdown.ts';
import { stripCodeFence } from '../utils/markdown.ts';
import { buildShareUrl, encodeShareConfig, decodeShareConfig } from '../utils/share-config.ts';
import { extractTextFromPDF } from '../utils/pdf-parser.ts';

// Application-scoped runtime. Owns initialization of the logic layer:
// loading settings, connecting to Turso and seeding categories. Pages and
// components must not call initTurso/seedCategories directly — they go
// through this object, which guarantees the logic layer is initialized
// exactly once regardless of which page is mounted first.
export class Runtime {
  private _settings: AppSettings | null = null;
  private _settingsStore: Settings | null = null;
  private _initPromise: Promise<void> | null = null;

  // Per-table repository instances, built individually from the live Turso
  // client. They are (re)built on every successful connect and cleared on
  // failure; getters lazily construct them from the client if missing.
  private _documents: DocumentRepository | null = null;
  private _actionItems: ActionItemRepository | null = null;
  private _categories: CategoryRepository | null = null;
  private _analysisJobs: AnalysisJobRepository | null = null;
  private _chatMessages: ChatMessageRepository | null = null;
  private _appSettings: AppSettingsRepository | null = null;

  // AI domain objects, built synchronously from the current LanguageModel.
  // The model is resolved in bootstrap (and re-resolved on settings save),
  // then the classes are constructed from it — mirroring how repositories
  // are built from the Turso client. Components consume these instances only.
  private _model: LanguageModel | null = null;
  private _converter: Converter | null = null;
  private _analyzer: Analyzer | null = null;
  private _documentChat: DocumentChat | null = null;

  // ── initialization (application-scoped, idempotent) ──

  async init(): Promise<void> {
    if (!this._initPromise) {
      this._initPromise = this._bootstrap();
    }
    return this._initPromise;
  }

  private async _bootstrap(): Promise<void> {
    try {
      this._settingsStore = new Settings(null, null);
      this._settings = await this._settingsStore.get();
      await this._applySharedConfig(this._settings);
      if (this._settings.tursoUrl && this._settings.tursoToken) {
        await this._connect();
      }
      await this._rebuildAI();
    } catch {
      // bootstrap failure must not block app startup
    }
  }

  private async _applySharedConfig(settings: AppSettings): Promise<void> {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('config');
    if (!encoded) return;
    const config = decodeShareConfig(encoded);
    if (!config) return;
    settings.aiProvider = {
      baseUrl: config.aiBaseUrl,
      apiKey: config.aiApiKey,
      model: config.aiModel,
    };
    settings.tursoUrl = config.tursoUrl;
    settings.tursoToken = config.tursoToken;
    await this.saveSettings(settings);
    const url = new URL(window.location.href);
    url.searchParams.delete('config');
    window.history.replaceState({}, '', url.toString());
  }

  // ── connection (re)initialization ──

  async connect(): Promise<boolean> {
    if (!this._settings) this._settings = await this.getSettings();
    return this._connect();
  }

  private async _connect(): Promise<boolean> {
    if (!this._settings) return false;
    const ok = await initTurso(this._settings.tursoUrl, this._settings.tursoToken);
    if (ok) {
      this._buildRepos();
      this._settingsStore = new Settings(this._appSettings!, this._categories!);
      await this._settingsStore.seedCategories();
    } else {
      this._clearRepos();
    }
    return ok;
  }

  isConnected(): boolean {
    return isTursoConnected();
  }

  getLastError(): string {
    return getLastError();
  }

  // ── repositories (each instantiated separately at the runtime root) ──

  private _requireClient(): TursoClient {
    const client = getClient();
    if (!client) {
      throw new Error('Not connected to the cloud database. Connect in Settings first.');
    }
    return client as unknown as TursoClient;
  }

  private _buildRepos(): void {
    const client = this._requireClient();
    this._documents = new DocumentRepository(client);
    this._actionItems = new ActionItemRepository(client);
    this._categories = new CategoryRepository(client);
    this._analysisJobs = new AnalysisJobRepository(client);
    this._chatMessages = new ChatMessageRepository(client);
    this._appSettings = new AppSettingsRepository(client);
  }

  private _clearRepos(): void {
    this._documents = null;
    this._actionItems = null;
    this._categories = null;
    this._analysisJobs = null;
    this._chatMessages = null;
    this._appSettings = null;
  }

  get documents(): DocumentRepository {
    if (!this._documents) this._documents = new DocumentRepository(this._requireClient());
    return this._documents;
  }

  get actionItems(): ActionItemRepository {
    if (!this._actionItems) this._actionItems = new ActionItemRepository(this._requireClient());
    return this._actionItems;
  }

  get categories(): CategoryRepository {
    if (!this._categories) this._categories = new CategoryRepository(this._requireClient());
    return this._categories;
  }

  get analysisJobs(): AnalysisJobRepository {
    if (!this._analysisJobs) this._analysisJobs = new AnalysisJobRepository(this._requireClient());
    return this._analysisJobs;
  }

  get chatMessages(): ChatMessageRepository {
    if (!this._chatMessages) this._chatMessages = new ChatMessageRepository(this._requireClient());
    return this._chatMessages;
  }

  // ── AI domain objects ──

  private async _rebuildAI(): Promise<void> {
    if (!this._settings) return;
    resetModel();
    this._model = await getModel(this._settings);
    this._buildAI();
  }

  private _buildAI(): void {
    if (!this._model || !this._settings) {
      throw new Error('AI model is not configured. Set it up in Settings first.');
    }
    this._converter = new Converter({ model: this._model, prompt: this._settings.improvePrompt });
    this._analyzer = new Analyzer({ model: this._model, prompt: this._settings.analysisPrompt });
    this._documentChat = new DocumentChat({ model: this._model, prompt: this._settings.chatPrompt });
  }

  get converter(): Converter {
    if (!this._converter) this._buildAI();
    return this._converter!;
  }

  get analyzer(): Analyzer {
    if (!this._analyzer) this._buildAI();
    return this._analyzer!;
  }

  get documentChat(): DocumentChat {
    if (!this._documentChat) this._buildAI();
    return this._documentChat!;
  }

  // ── settings ──

  async getSettings(): Promise<AppSettings> {
    if (this._settings) return this._settings;
    if (!this._settingsStore) this._settingsStore = new Settings(null, null);
    this._settings = await this._settingsStore.get();
    return this._settings;
  }

  async saveSettings(settings: AppSettings): Promise<boolean> {
    if (!this._settingsStore) this._settingsStore = new Settings(null, null);
    this._settings = settings;
    await this._settingsStore.save(settings);
    await this._rebuildAI();
    const ok = await this._connect();
    if (ok) {
      // persist prompts into the cloud app-settings record now that we are connected
      await this._settingsStore.save(settings);
    }
    return ok;
  }

  // ── service dependency wiring ──

  private _queueDeps(): AnalysisQueueDeps {
    return {
      documents: this.documents,
      analysisJobs: this.analysisJobs,
      actionItems: this.actionItems,
      categories: this.categories,
      getSettings: () => this.getSettings(),
      converter: this.converter,
      analyzer: this.analyzer,
    };
  }

  private _importDeps(): BulkImportDeps {
    return {
      documents: this.documents,
      analysisJobs: this.analysisJobs,
    };
  }

  // ── namespaces ──

  get ai() {
    return {
      resetModel,
      testAIConnection: (settings: AppSettings) => testAIConnection(settings),
      converter: this.converter,
      analyzer: this.analyzer,
      documentChat: this.documentChat,
      documentContentText,
    };
  }

  services = {
    processQueue: (docIds?: string[], onProgress?: QueueCallback) =>
      processQueue(this._queueDeps(), docIds, onProgress),
    scanAndImport: (onProgress?: (p: ScanProgress) => void) =>
      scanAndImport(this._importDeps(), onProgress),
    scanAndImportRoot: (onProgress?: (p: ScanProgress) => void) =>
      scanAndImportRoot(this._importDeps(), onProgress),
  };

  storage = {
    getStorageProvider,
    getStorageConfig,
    saveStorageConfig,
    updateStorageConfig,
    resetStorageProvider,
    recreateStorageProvider,
    DropboxStorageProvider,
    LocalStorageProvider,
    isSupportedFileType,
    inferType,
    readFileAsText,
    computeFileHash,
  };

  util = {
    brandId,
    brandMarkdown,
    stripCodeFence,
    buildShareUrl,
    encodeShareConfig,
    decodeShareConfig,
    extractTextFromPDF,
  };
}

export const runtime = new Runtime();

export type { BrandedId } from './model/id.ts';
export type { Urgency } from './model/common.ts';
export type { Document, DocumentId, DocumentStatus } from './model/document.ts';
export type { ActionItem, ActionItemId } from './model/action-item.ts';
export type { Category, CategoryId } from './model/category.ts';
export type { AnalysisJob, AnalysisJobId, AnalysisJobStatus } from './model/analysis-job.ts';
export type { AnalysisResult } from './model/analysis-result.ts';
export type { ChatMessage, ChatMessageId, ChatRole } from './model/chat-message.ts';
export type { Markdown } from './model/markdown.ts';
export type { AnalysisError } from './model/analysis-error.ts';
export type { AppSettingsRecord, AppSettingsRecordId } from './model/app-settings.ts';

export type { AppSettings, AIProviderConfig } from '../db/settings.ts';
export type { StorageConfig, StorageProvider, FileEntry } from '../services/storage/types.ts';
export type { ScanProgress } from '../services/bulk-import.ts';
export type { QueueCallback } from '../services/analysis-queue.ts';
export type { SharedConfig } from '../utils/share-config.ts';
