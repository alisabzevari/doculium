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
    resetModel();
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
    };
  }

  private _importDeps(): BulkImportDeps {
    return {
      documents: this.documents,
      analysisJobs: this.analysisJobs,
    };
  }

  // ── namespaces ──

  ai = {
    getModel: (settings: AppSettings) => getModel(settings),
    resetModel,
    testAIConnection: (settings: AppSettings) => testAIConnection(settings),
    DocumentChat,
    documentContentText,
    Converter,
    Analyzer,
  };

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
