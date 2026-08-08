import { LitElement, html } from 'lit';
import { customElement, property, state, query } from 'lit/decorators.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { marked } from 'marked';
import { tool } from 'ai';
import type { ModelMessage, ToolSet } from 'ai';
import { z } from 'zod';
import { DocumentChat } from '../domain/ai/document-chat.ts';
import { documentContentText } from '../domain/ai/document-content.ts';
import { getModel } from '../ai/provider.ts';
import { getSettings } from '../db/config-store.ts';
import { getRepositories } from '../db/runtime.ts';
import { v4 as uuid } from 'uuid';
import { brandId } from '../domain/model/id.ts';
import type { Document, DocumentId } from '../domain/model/document.ts';
import type { ChatMessageId } from '../domain/model/chat-message.ts';
import type { ActionItemId } from '../domain/model/action-item.ts';
import { stripCodeFence } from '../utils/markdown.ts';

marked.setOptions({ breaks: true, gfm: true });

interface DisplayMessage {
  role: 'user' | 'assistant';
  content: string;
}

@customElement('document-chat')
export class DocumentChatComponent extends LitElement {
  @property({ attribute: false }) document: Document | null = null;
  @state() private messages: DisplayMessage[] = [];
  @state() private loading = false;
  @state() private input = '';
  @state() private toolInProgress = '';

  @query('.chat-input') inputEl!: HTMLInputElement;

  private conversation: ModelMessage[] = [];
  private toolsRan = false;

  createRenderRoot() { return this; }

  async connectedCallback() {
    super.connectedCallback();
    if (this.document) {
      try {
        const stored = await getRepositories().chatMessages.getChatMessages(this.document.id);
        this.messages = stored.map(m => ({ role: m.role, content: m.content }));
        this.conversation = stored.map(m => ({ role: m.role, content: m.content }));
      } catch {
        // not connected — no stored chat available
      }
      await this.updateComplete;
      this._scrollDown();
    }
  }

  private async _save(role: 'user' | 'assistant', content: string) {
    if (!this.document) return;
    const now = Temporal.Now.instant();
    await getRepositories().chatMessages.addChatMessage({
      id: brandId<ChatMessageId>(uuid()),
      documentId: this.document.id,
      role,
      content,
      createdAt: now,
      updatedAt: now,
    });
  }

  private _tools(): ToolSet {
    const documentId = this.document?.id ?? brandId<DocumentId>('');
    return {
      add_action_item: tool({
        description: 'Add an action item for this document',
        inputSchema: z.object({
          text: z.string().describe('The action item text'),
          urgency: z.enum(['low', 'medium', 'high', 'critical']).optional(),
        }),
        execute: async ({ text, urgency }) => {
          this.toolsRan = true;
          const now = Temporal.Now.instant();
          await getRepositories().actionItems.addActionItem({
            id: brandId<ActionItemId>(uuid()),
            documentId,
            text,
            urgency: urgency ?? 'medium',
            completed: false,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
            dueDate: null,
          });
          return { success: true };
        },
      }),
      mark_action_item_done: tool({
        description: 'Mark an action item as completed',
        inputSchema: z.object({
          id: z.string().describe('The action item ID'),
        }),
        execute: async ({ id }) => {
          this.toolsRan = true;
          await getRepositories().actionItems.markActionItemDone(brandId<ActionItemId>(id));
          return { success: true };
        },
      }),
      list_action_items: tool({
        description: 'List all action items for this document',
        inputSchema: z.object({}),
        execute: async () => {
          this.toolsRan = true;
          const items = await getRepositories().actionItems.getActionItemsByDocument(documentId);
          return items.map(i => ({ id: i.id, text: i.text, urgency: i.urgency, completed: i.completed }));
        },
      }),
    };
  }

  private async _send() {
    const text = this.input.trim();
    if (!text || this.loading || !this.document) return;

    this.input = '';
    this.toolsRan = false;
    this.conversation.push({ role: 'user', content: text });
    this.messages = [...this.messages, { role: 'user', content: text }];
    this.loading = true;
    this._save('user', text);

    try {
      const settings = await getSettings();
      const model = await getModel();
      const chat = new DocumentChat({ model, prompt: settings.chatPrompt });
      this.toolInProgress = '';
      const result = await chat.chat(this.document, this.conversation, {
        tools: this._tools(),
      });

      if (this.toolsRan) {
        this.dispatchEvent(new CustomEvent('action-items-changed', { bubbles: true, composed: true }));
      }

      if (result.text) {
        this.conversation.push({ role: 'assistant', content: result.text });
        this.messages = [...this.messages, { role: 'assistant', content: result.text }];
        this._save('assistant', result.text);
      } else if (this.toolsRan) {
        this.conversation.push({ role: 'assistant', content: 'Done. What else?' });
        this.messages = [...this.messages, { role: 'assistant', content: 'Done. What else?' }];
        this._save('assistant', 'Done. What else?');
      }
    } catch (err: any) {
      const errorMsg = `Error: ${err.message}`;
      this.messages = [...this.messages, { role: 'assistant', content: errorMsg }];
      this._save('assistant', errorMsg);
    }
    this.loading = false;
    this.toolInProgress = '';

    await this.updateComplete;
    this._scrollDown();
    this.inputEl?.focus();
  }

  private async _clear() {
    if (!this.document) return;
    await getRepositories().chatMessages.clearChatMessages(this.document.id);
    this.messages = [];
    this.conversation = [];
  }

  private _handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this._send();
    }
  }

  private _scrollDown() {
    const container = this.renderRoot.querySelector('.chat-scroll');
    if (container) container.scrollTop = container.scrollHeight;
  }

  private _renderMarkdown(text: string): string {
    try {
      return marked.parse(stripCodeFence(text)) as string;
    } catch {
      return text;
    }
  }

  render() {
    if (this.document && !documentContentText(this.document)) {
      return html`<div class="flex items-center justify-center p-8 text-sm opacity-50">Document text not available for chat.</div>`;
    }

    return html`
      <style>
        .chat-msg p { margin: 0; }
        .chat-msg p + p { margin-top: 0.5em; }
        .chat-msg ul, .chat-msg ol { padding-left: 1.25em; margin: 0.25em 0; }
        .chat-msg li { margin: 0.15em 0; }
        .chat-msg code { font-size: 0.85em; padding: 0.1em 0.3em; border-radius: 3px; background: var(--color-base-200); }
        .chat-msg pre { margin: 0.5em 0; padding: 0.75em; border-radius: 6px; overflow-x: auto; font-size: 0.85em; background: var(--color-base-200); }
        .chat-msg pre code { padding: 0; background: none; }
        .chat-msg h1, .chat-msg h2, .chat-msg h3, .chat-msg h4 { font-size: inherit; font-weight: 600; margin: 0.5em 0 0.25em; }
        .chat-msg strong { font-weight: 600; }
        .chat-msg a { text-decoration: underline; }
      </style>
      <div class="flex flex-col h-full min-h-[250px]" style="max-height: 70vh;">
        <div class="flex items-center justify-between px-4 py-2 border-b border-base-300">
          <span class="text-xs font-semibold opacity-60">Document Chat</span>
          ${this.messages.length > 0 ? html`
             <button class="tooltip btn btn-ghost btn-sm text-error" data-tip="Clear history" @click=${this._clear}>Clear</button>
          ` : ''}
        </div>
        <div class="chat-scroll flex-1 overflow-y-auto p-4 space-y-4">
          ${this.messages.length === 0 ? html`
            <div class="text-center text-sm opacity-40 mt-8">
              Ask a question about this document.
            </div>
          ` : this.messages.map(m => html`
            <div class="flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}">
              <div class="max-w-[80%] ${m.role === 'user'
                ? 'bg-primary text-primary-content px-4 py-2'
                : 'bg-base-300 px-4 py-2'}">
                ${m.role === 'user' ? html`
                  <p class="text-sm whitespace-pre-wrap">${m.content}</p>
                ` : html`
                  <div class="chat-msg text-sm">${unsafeHTML(this._renderMarkdown(m.content))}</div>
                `}
              </div>
            </div>
          `)}
          ${this.loading ? html`
            <div class="flex justify-start">
              <div class="bg-base-300 px-4 py-3 space-y-1">
                <span class="loading loading-dots loading-sm"></span>
                ${this.toolInProgress ? html`<div class="text-xs opacity-50">${this.toolInProgress}</div>` : ''}
              </div>
            </div>
          ` : ''}
        </div>
        <div class="border-t border-base-300 p-3">
          <div class="join w-full">
            <input
              class="input join-item flex-1 chat-input text-sm"
              .value=${this.input}
              @input=${(e: Event) => this.input = (e.target as HTMLInputElement).value}
              @keydown=${this._handleKeydown}
              placeholder="Ask about this document..."
              ?disabled=${this.loading} />
             <button class="tooltip btn join-item btn-primary btn-square" data-tip="Send" ?disabled=${this.loading || !this.input.trim()} @click=${this._send}>
              <icon-svg name="send" size="16"></icon-svg>
            </button>
          </div>
        </div>
      </div>
    `;
  }
}