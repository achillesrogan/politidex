import type { ReplyStore } from "./reply.mjs";

export function replyDb(db?: { query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }> } | null): ReplyStore | null;
