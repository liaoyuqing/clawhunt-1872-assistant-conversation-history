import type { Conversation, ConversationPage, ListQuery, Message } from "./types";

/**
 * S2-WB workbench shell owns the HTTP client and the base URL. In this ticket
 * the assistant history feature is wired against an injected fetcher so the UI
 * can be exercised without the backend, and the same calls hit the FastAPI
 * routes once USE_MOCK is false.
 */
export interface AssistantApi {
  list(query: ListQuery): Promise<ConversationPage>;
  messages(id: string, page?: number): Promise<{ items: Message[]; total: number; hasMore: boolean }>;
  rename(id: string, title: string): Promise<Conversation>;
  archive(id: string): Promise<Conversation>;
  remove(id: string): Promise<void>;
}

export const PAGE_SIZE = 20;

export class HttpAssistantApi implements AssistantApi {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  private url(path: string, params: Record<string, string | number | undefined>): string {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== "") qs.set(k, String(v));
    }
    const suffix = qs.toString();
    return this.baseUrl.replace(/\/$/, "") + path + (suffix ? "?" + suffix : "");
  }

  async list(query: ListQuery): Promise<ConversationPage> {
    const res = await this.fetchImpl(
      this.url("/api/assistant/conversations", {
        q: query.q,
        entry: query.entry,
        from: query.from,
        to: query.to,
        page: query.page ?? 1,
        page_size: PAGE_SIZE,
      })
    );
    if (!res.ok) throw new Error("list failed: " + res.status);
    const body = (await res.json()) as {
      items: Conversation[];
      total: number;
      page: number;
      page_size: number;
      has_more: boolean;
    };
    return {
      items: body.items,
      total: body.total,
      page: body.page,
      pageSize: body.page_size,
      hasMore: body.has_more,
    };
  }

  async messages(id: string, page = 1) {
    const res = await this.fetchImpl(
      this.url("/api/assistant/conversations/" + encodeURIComponent(id) + "/messages", {
        page,
        page_size: PAGE_SIZE,
      })
    );
    if (!res.ok) throw new Error("messages failed: " + res.status);
    const body = (await res.json()) as {
      items: Message[];
      total: number;
      has_more: boolean;
    };
    return { items: body.items, total: body.total, hasMore: body.has_more };
  }

  async rename(id: string, title: string): Promise<Conversation> {
    const res = await this.fetchImpl(
      this.url("/api/assistant/conversations/" + encodeURIComponent(id), {}),
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      }
    );
    if (!res.ok) throw new Error("rename failed: " + res.status);
    return (await res.json()) as Conversation;
  }

  async archive(id: string): Promise<Conversation> {
    const res = await this.fetchImpl(
      this.url("/api/assistant/conversations/" + encodeURIComponent(id), {}),
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      }
    );
    if (!res.ok) throw new Error("archive failed: " + res.status);
    return (await res.json()) as Conversation;
  }

  async remove(id: string): Promise<void> {
    const res = await this.fetchImpl(
      this.url("/api/assistant/conversations/" + encodeURIComponent(id), {}),
      { method: "DELETE" }
    );
    if (!res.ok) throw new Error("remove failed: " + res.status);
  }
}
