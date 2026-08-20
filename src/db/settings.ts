import { brandId } from '../domain/model/id.ts';
import type { AppSettingsRecordId } from '../domain/model/app-settings.ts';
import type { AppSettingsRepository } from './app-settings-repository.ts';
import type { CategoryRepository } from './category-repository.ts';
import type { Category, CategoryId } from '../domain/model/category.ts';

export interface AIProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AppSettings {
  aiProvider: AIProviderConfig;
  analysisPrompt: string;
  searchPrompt: string;
  chatPrompt: string;
  improvePrompt: string;
  tursoUrl: string;
  tursoToken: string;
  theme: string;
  categories: string[];
}

const STORAGE_KEY = 'doculium-settings';

const DEFAULT_ANALYSIS_PROMPT = `You are a document analysis assistant. Analyze the document text below and return ONLY a valid JSON object with EXACTLY this structure (no markdown, no code fences, no extra text):

{
  "summary": "2-3 sentence summary of what this document is about",
  "audience": "who sent this / who is it addressed to",
  "urgency": "low",
  "actionItems": ["action item 1", "action item 2"],
  "taxRelevant": false,
  "category": "Misc",
  "year": 2026,
  "month": null,
  "suggestedFilename": "descriptive-filename.pdf",
  "dateFrom": null,
  "dateTo": null,
  "tags": ["keyword1", "keyword2"]
}

Rules:
- urgency must be one of: "low", "medium", "high", "critical"
- category must be one of the valid categories listed below. Never invent a new category.
- year is the 4-digit year this document relates to
- month is 1-12 or null
- dateFrom and dateTo are ISO date strings (e.g. "2026-01-15") or null
- suggestedFilename should be a clean descriptive filename with extension
- taxRelevant is boolean
- actionItems and tags are arrays of strings

Important conventions:
- Any document from DSL bank including its bank statements should go to Home category.

Valid categories:`;

const DEFAULT_SEARCH_PROMPT = `Given the user's search query and the following document summaries, return only the IDs of the most relevant documents as a JSON array of strings. Do not include any other text or formatting.`;

const DEFAULT_CHAT_PROMPT = `You are a helpful assistant analyzing a document. Answer questions based on the document content. If the answer is not in the document, say so.`;

const DEFAULT_IMPROVE_PROMPT = `You are a document text formatting assistant. Your task is to convert raw extracted text from a PDF into clean, well-structured markdown.

Rules:
- Convert headings, paragraphs, lists, and tables into proper markdown syntax.
- Do NOT add any commentary, metadata, or notes outside the markdown content.
- Keep all original text content — do not summarize or omit anything.
- Preserve the reading order and structure of the original document.
- Use ## and ### for section headings based on the document's hierarchy.
- Format lists with - or 1. as appropriate.
- Format tables with | column | syntax.
- Use **bold** where the original has strong emphasis.
- Ignore headers, footers, page numbers, and repetitive watermarks.`;

function envDefaults(): Partial<AppSettings> {
  if (!import.meta.env.DEV) return {};
  const env = import.meta.env as Record<string, string>;
  return {
    aiProvider: {
      baseUrl: env.VITE_DOCULIUM_BASE_URL || 'https://api.openai.com',
      apiKey: env.VITE_DOCULIUM_API_KEY || '',
      model: env.VITE_DOCULIUM_MODEL || 'gpt-4o',
    },
    tursoUrl: env.VITE_DOCULIUM_TURSO_URL || '',
    tursoToken: env.VITE_DOCULIUM_TURSO_TOKEN || '',
    theme: env.VITE_DOCULIUM_THEME || 'cupcake',
  };
}

function localStorageDefaults(): Partial<AppSettings> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return {};
}

const LOCAL_FALLBACKS: AppSettings = {
  aiProvider: {
    baseUrl: 'https://api.openai.com',
    apiKey: '',
    model: 'gpt-4o',
  },
  analysisPrompt: DEFAULT_ANALYSIS_PROMPT,
  searchPrompt: DEFAULT_SEARCH_PROMPT,
  chatPrompt: DEFAULT_CHAT_PROMPT,
  improvePrompt: DEFAULT_IMPROVE_PROMPT,
  tursoUrl: '',
  tursoToken: '',
  theme: 'cupcake',
  categories: ['Home', 'Education', 'Car', 'Medical', 'Misc', 'Work'],
};

const DEFAULT_CATEGORIES: Omit<Category, 'createdAt' | 'updatedAt'>[] = [
  { id: brandId<CategoryId>('cat-home'), name: 'Home', icon: '🏠', color: 'primary', isBuiltIn: true, order: 0 },
  { id: brandId<CategoryId>('cat-education'), name: 'Education', icon: '🎓', color: 'secondary', isBuiltIn: true, order: 1 },
  { id: brandId<CategoryId>('cat-car'), name: 'Car', icon: '🚗', color: 'error', isBuiltIn: true, order: 2 },
  { id: brandId<CategoryId>('cat-medical'), name: 'Medical', icon: '🏥', color: 'success', isBuiltIn: true, order: 3 },
  { id: brandId<CategoryId>('cat-misc'), name: 'Misc', icon: '📋', color: 'ghost', isBuiltIn: true, order: 4 },
  { id: brandId<CategoryId>('cat-work'), name: 'Work', icon: '💼', color: 'warning', isBuiltIn: true, order: 5 },
];

// Application settings with constructor-injected repositories. Repositories may
// be null before a Turso connection exists — reads/writes then degrade to
// local-only (localStorage) behavior instead of throwing.
export class Settings {
  constructor(
    private appSettings: AppSettingsRepository | null,
    private categories: CategoryRepository | null,
  ) {}

  getDefaultCategories(): Category[] {
    const now = Temporal.Now.instant();
    return DEFAULT_CATEGORIES.map((c) => ({ ...c, createdAt: now, updatedAt: now }));
  }

  async get(): Promise<AppSettings> {
    const local = localStorageDefaults();
    const env = envDefaults();

    let prompts: Partial<Pick<AppSettings, 'analysisPrompt' | 'searchPrompt' | 'chatPrompt' | 'improvePrompt'>> = {};
    try {
      const row = await this.appSettings?.getAppSettings();
      if (row) {
        prompts = {
          analysisPrompt: row.analysisPrompt,
          searchPrompt: row.searchPrompt,
          chatPrompt: row.chatPrompt,
          improvePrompt: row.improvePrompt,
        };
      }
    } catch { /* not connected yet — use defaults */ }

    return {
      ...LOCAL_FALLBACKS,
      ...env,
      ...local,
      ...prompts,
    };
  }

  async save(settings: AppSettings): Promise<void> {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      aiProvider: settings.aiProvider,
      tursoUrl: settings.tursoUrl,
      tursoToken: settings.tursoToken,
      theme: settings.theme,
      categories: settings.categories,
    }));

    try {
      await this.appSettings?.saveAppSettings({
        id: brandId<AppSettingsRecordId>('default'),
        analysisPrompt: settings.analysisPrompt,
        searchPrompt: settings.searchPrompt,
        chatPrompt: settings.chatPrompt,
        improvePrompt: settings.improvePrompt,
        updatedAt: Temporal.Now.instant(),
      });
    } catch { /* not connected yet — will be pushed after initTurso */ }
  }

  async seedCategories(): Promise<void> {
    try {
      if (!this.categories) return;
      if (await this.categories.getCategoryCount() > 0) return;
      for (const cat of this.getDefaultCategories()) {
        await this.categories.addCategory(cat);
      }
    } catch { /* not connected yet */ }
  }
}
