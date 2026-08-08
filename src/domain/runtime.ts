import { getRepositories } from '../db/repositories.ts';
import type { Repositories } from '../db/repository.ts';
import { getSettings, saveSettings, seedCategories } from '../db/config-store.ts';
import type { AppSettings, AIProviderConfig } from '../db/config-store.ts';
import { initTurso, isTursoConnected, getLastError } from '../db/turso-sync.ts';
import type { DocumentRepository } from '../db/document-repository.ts';
import type { ActionItemRepository } from '../db/action-item-repository.ts';
import type { CategoryRepository } from '../db/category-repository.ts';
import type { AnalysisJobRepository } from '../db/analysis-job-repository.ts';
import type { ChatMessageRepository } from '../db/chat-message-repository.ts';
import type { AppSettingsRepository } from '../db/app-settings-repository.ts';
import { getModel, resetModel, testAIConnection } from '../ai/provider.ts';
import { DocumentChat } from './ai/document-chat.ts';
import { documentContentText } from './ai/document-content.ts';
import { Converter } from './ai/converter.ts';
import { Analyzer } from './ai/analyzer.ts';
import { processQueue } from '../services/analysis-queue.ts';
import { scanAndImport, scanAndImportRoot } from '../services/bulk-import.ts';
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
  private _initPromise: Promise<void> | null = null;
  private _repos: Repositories | null = null;

  // ── initialization (application-scoped, idempotent) ──

  async init(): Promise<void> {
    if (!this._initPromise) {
      this._initPromise = this._bootstrap();
    }
    return this._initPromise;
  }

  private async _bootstrap(): Promise<void> {
    try {
      this._settings = await getSettings();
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
    if (!this._settings) this._settings = await getSettings();
    return this._connect();
  }

  private async _connect(): Promise<boolean> {
    if (!this._settings) return false;
    const ok = await initTurso(this._settings.tursoUrl, this._settings.tursoToken);
    if (ok) {
      this._repos = getRepositories();
      await seedCategories();
    } else {
      this._repos = null;
    }
    return ok;
  }

  isConnected(): boolean {
    return isTursoConnected();
  }

  getLastError(): string {
    return getLastError();
  }

  // ── repository instances (each separate at the runtime root) ──

  private _require(): Repositories {
    if (!this._repos) {
      this._repos = getRepositories();
    }
    return this._repos;
  }

  get documents(): DocumentRepository {
    return this._require().documents;
  }

  get actionItems(): ActionItemRepository {
    return this._require().actionItems;
  }

  get categories(): CategoryRepository {
    return this._require().categories;
  }

  get analysisJobs(): AnalysisJobRepository {
    return this._require().analysisJobs;
  }

  get chatMessages(): ChatMessageRepository {
    return this._require().chatMessages;
  }

  get appSettings(): AppSettingsRepository {
    return this._require().appSettings;
  }

  // ── settings ──

  async getSettings(): Promise<AppSettings> {
    if (this._settings) return this._settings;
    this._settings = await getSettings();
    return this._settings;
  }

  async saveSettings(settings: AppSettings): Promise<boolean> {
    await saveSettings(settings);
    this._settings = settings;
    resetModel();
    const ok = await this._connect();
    if (ok) {
      // persist prompts into the cloud app-settings record now that we are connected
      await saveSettings(settings);
    }
    return ok;
  }

  // ── namespaces ──

  ai = {
    getModel,
    resetModel,
    testAIConnection,
    DocumentChat,
    documentContentText,
    Converter,
    Analyzer,
  };

  services = {
    processQueue,
    scanAndImport,
    scanAndImportRoot,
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

export type { AppSettings, AIProviderConfig } from '../db/config-store.ts';
export type { Repositories } from '../db/repository.ts';
export type { StorageConfig, StorageProvider, FileEntry } from '../services/storage/types.ts';
export type { ScanProgress } from '../services/bulk-import.ts';
export type { QueueCallback } from '../services/analysis-queue.ts';
export type { SharedConfig } from '../utils/share-config.ts';
