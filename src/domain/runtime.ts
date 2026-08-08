import { getRepositories } from '../db/repositories.ts';
import { getSettings, saveSettings, seedCategories, getDefaultCategories } from '../db/config-store.ts';
import { initTurso, isTursoConnected, getLastError } from '../db/turso-sync.ts';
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

// Single entry point for the Doculium logic layer. The UI layer must
// interact with the logic layer only through this object.
export const runtime = {
  db: {
    getRepositories,
    getSettings,
    saveSettings,
    seedCategories,
    getDefaultCategories,
    initTurso,
    isTursoConnected,
    getLastError,
  },
  ai: {
    getModel,
    resetModel,
    testAIConnection,
    DocumentChat,
    documentContentText,
    Converter,
    Analyzer,
  },
  services: {
    processQueue,
    scanAndImport,
    scanAndImportRoot,
  },
  storage: {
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
  },
  util: {
    brandId,
    brandMarkdown,
    stripCodeFence,
    buildShareUrl,
    encodeShareConfig,
    decodeShareConfig,
    extractTextFromPDF,
  },
};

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
