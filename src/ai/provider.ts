import { createOpenAI } from '@ai-sdk/openai';
import type { LanguageModel } from 'ai';
import { getSettings } from '../db/config-store.ts';

let cachedKey = '';
let cachedModel: LanguageModel | null = null;

export async function getModel(): Promise<LanguageModel> {
  const { aiProvider } = await getSettings();
  const key = `${aiProvider.baseUrl}\u0000${aiProvider.apiKey}\u0000${aiProvider.model}`;
  if (cachedModel && cachedKey === key) return cachedModel;

  const provider = createOpenAI({
    apiKey: aiProvider.apiKey || undefined,
    baseURL: aiProvider.baseUrl,
  });
  cachedModel = provider.chat(aiProvider.model);
  cachedKey = key;
  return cachedModel;
}

export function resetModel(): void {
  cachedKey = '';
  cachedModel = null;
}

export async function testAIConnection(): Promise<boolean> {
  try {
    const { aiProvider } = await getSettings();
    const response = await fetch(`${aiProvider.baseUrl.replace(/\/$/, '')}/v1/models`, {
      headers: aiProvider.apiKey ? { Authorization: `Bearer ${aiProvider.apiKey}` } : undefined,
    });
    return response.ok;
  } catch {
    return false;
  }
}