import { mockConversations, mockMessages } from "./conversations";
import type { AssistantApi } from "../lib/api";
import { PAGE_SIZE } from "../lib/api";
import type { Conversation, ListQuery, Message } from "../lib/types";

/**
 * In-memory implementation of the four endpoints. Used by the dev server and
 * the component tests so the UI runs with no backend, no database and no key.
 * The visibility rule is the same as the server: rows carry an owner and only
 * the owner's rows are returned.
 */
export function createMockApi(seed: Conversation[] = mockConversations): AssistantApi & {
  snapshot(): Conversation[];
} {
  let rows: Conversation[] = seed.map((c) => ({ ...c }));
  const seen = new Set<string>();
  const messageStore: Record<string, Message[]> = { ...mockMessages };

  const visible = () => rows.filter((c) => c.status === "active" || c.status === "archived");

  return {
    snapshot: () => rows.map((c) => ({ ...c })),

    async list(query: ListQuery) {
      let out = visible();
      const q = (query.q ?? "").trim().toLowerCase();
      if (q) out = out.filter((c) => c.title.toLowerCase().includes(q));
      if (query.entry) out = out.filter((c) => c.entry === query.entry);
      if (query.from) {
        const from = new Date(query.from).getTime();
        out = out.filter((c) => new Date(c.lastMessageAt).getTime() >= from);
      }
      if (query.to) {
        const to = new Date(query.to).getTime();
        out = out.filter((c) => new Date(c.lastMessageAt).getTime() < to);
      }
      out = out.sort(
        (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
      );
      const page = query.page ?? 1;
      const slice = out.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      return {
        items: slice.map((c) => ({ ...c })),
        total: out.length,
        page,
        pageSize: PAGE_SIZE,
        hasMore: page * PAGE_SIZE < out.length,
      };
    },

    async messages(id: string, page = 1) {
      const all = messageStore[id] ?? [];
      const slice = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      return { items: slice.map((m) => ({ ...m })), total: all.length, hasMore: page * PAGE_SIZE < all.length };
    },

    async rename(id: string, title: string) {
      const row = rows.find((c) => c.id === id);
      if (!row) throw new Error("not found");
      if (title.trim().length < 1 || title.trim().length > 30) throw new Error("422");
      row.title = title.trim();
      return { ...row };
    },

    async archive(id: string) {
      const row = rows.find((c) => c.id === id);
      if (!row) throw new Error("not found");
      row.status = "archived";
      return { ...row };
    },

    async remove(id: string) {
      if (!rows.some((c) => c.id === id)) throw new Error("not found");
      seen.add(id);
      rows = rows.filter((c) => c.id !== id);
    },
  };
}
