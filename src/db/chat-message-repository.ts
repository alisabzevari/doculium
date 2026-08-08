import { brandId } from "../domain/model/id.ts";
import type {
  ChatMessage,
  ChatMessageId,
  ChatRole,
} from "../domain/model/chat-message.ts";
import type { DocumentId } from "../domain/model/document.ts";
import { text, instantFrom, instantTo, type TursoClient } from "./turso.ts";

const CHAT_MESSAGE_COLS = "id, documentId, role, content, createdAt, updatedAt";
const CHAT_MESSAGE_PLACEHOLDER = CHAT_MESSAGE_COLS.split(", ")
  .map(() => "?")
  .join(", ");

export class ChatMessageRepository {
  constructor(private client: TursoClient) {}

  async getChatMessages(docId: DocumentId): Promise<ChatMessage[]> {
    const result = await this.client.execute({
      sql: "SELECT * FROM chat_messages WHERE documentId = ? ORDER BY createdAt ASC",
      args: [docId],
    });
    return result.rows.map((r) =>
      mapToChatMessage(r as Record<string, unknown>),
    );
  }

  async addChatMessage(msg: ChatMessage): Promise<ChatMessageId> {
    const row = toChatMessageRow(msg);
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO chat_messages (${CHAT_MESSAGE_COLS}) VALUES (${CHAT_MESSAGE_PLACEHOLDER})`,
      args: [
        row.id,
        row.documentId,
        row.role,
        row.content,
        row.createdAt,
        row.updatedAt,
      ],
    });
    return msg.id;
  }

  async clearChatMessages(docId: DocumentId): Promise<void> {
    await this.client.execute({
      sql: "DELETE FROM chat_messages WHERE documentId = ?",
      args: [docId],
    });
  }
}

// ── chat message mappers ──────────────────────────────────────────────────────

function toChatMessageRow(msg: ChatMessage): {
  id: ChatMessageId;
  documentId: DocumentId;
  role: ChatRole;
  content: string;
  createdAt: string;
  updatedAt: string;
} {
  return {
    id: msg.id,
    documentId: msg.documentId,
    role: msg.role,
    content: msg.content,
    createdAt: instantTo(msg.createdAt),
    updatedAt: instantTo(msg.updatedAt),
  };
}

function mapToChatMessage(r: Record<string, unknown>): ChatMessage {
  return {
    id: brandId<ChatMessageId>(r.id),
    documentId: brandId<DocumentId>(r.documentId ?? ""),
    role: (text(r.role, "user") || "user") as ChatRole,
    content: text(r.content),
    createdAt: instantFrom(text(r.createdAt)),
    updatedAt: instantFrom(text(r.updatedAt)),
  };
}
