import { useCallback, useEffect, useRef, useState } from "react";
import type { AssistantApi } from "../lib/api";
import type { Conversation, ListQuery } from "../lib/types";

export interface UseConversationsResult {
  items: Conversation[];
  total: number;
  loading: boolean;
  error: string | null;
  query: ListQuery;
  setKeyword(raw: string): void;
  setEntry(entry: ListQuery["entry"]): void;
  loadMore(): void;
  hasMore: boolean;
  rename(id: string, title: string): Promise<void>;
  archive(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  refresh(): Promise<void>;
}

export const SEARCH_DEBOUNCE_MS = 300;

export function useConversations(api: AssistantApi): UseConversationsResult {
  const [query, setQuery] = useState<ListQuery>({ page: 1 });
  const [items, setItems] = useState<Conversation[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);
  const appendNext = useRef(false);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const fetchPage = useCallback(
    async (next: ListQuery, append: boolean) => {
      const ticket = ++requestId.current;
      setLoading(true);
      setError(null);
      try {
        const page = await api.list(next);
        if (ticket !== requestId.current) return;
        setItems((prev) => (append ? mergeUnique(prev, page.items) : page.items));
        setTotal(page.total);
        setHasMore(page.hasMore);
      } catch (e) {
        if (ticket !== requestId.current) return;
        setError(e instanceof Error ? e.message : "加载失败");
      } finally {
        if (ticket === requestId.current) setLoading(false);
      }
    },
    [api]
  );

  useEffect(() => {
    const append = appendNext.current && (query.page ?? 1) > 1;
    appendNext.current = false;
    void fetchPage(query, append);
  }, [fetchPage, query]);

  const setKeyword = useCallback((raw: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setQuery((prev) => ({ ...prev, q: raw.trim() || undefined, page: 1 }));
    }, SEARCH_DEBOUNCE_MS);
  }, []);

  const setEntry = useCallback((entry: ListQuery["entry"]) => {
    setQuery((prev) => ({ ...prev, entry, page: 1 }));
  }, []);

  const loadMore = useCallback(() => {
    appendNext.current = true;
    setQuery((prev) => ({ ...prev, page: (prev.page ?? 1) + 1 }));
  }, []);

  const refresh = useCallback(async () => {
    await fetchPage({ ...query, page: 1 }, false);
  }, [fetchPage, query]);

  const rename = useCallback(
    async (id: string, title: string) => {
      const before = items;
      setItems((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
      try {
        await api.rename(id, title);
      } catch (e) {
        setItems(before);
        setError(e instanceof Error ? e.message : "重命名失败");
        throw e;
      }
    },
    [api, items]
  );

  const archive = useCallback(
    async (id: string) => {
      const before = items;
      setItems((prev) => prev.filter((c) => c.id !== id));
      try {
        await api.archive(id);
      } catch (e) {
        setItems(before);
        setError(e instanceof Error ? e.message : "归档失败");
        throw e;
      }
    },
    [api, items]
  );

  const remove = useCallback(
    async (id: string) => {
      const before = items;
      const beforeTotal = total;
      setItems((prev) => prev.filter((c) => c.id !== id));
      setTotal((t) => Math.max(0, t - 1));
      try {
        await api.remove(id);
      } catch (e) {
        setItems(before);
        setTotal(beforeTotal);
        setError(e instanceof Error ? e.message : "删除失败");
        throw e;
      }
    },
    [api, items, total]
  );

  return {
    items,
    total,
    loading,
    error,
    query,
    setKeyword,
    setEntry,
    loadMore,
    hasMore,
    rename,
    archive,
    remove,
    refresh,
  };
}

function mergeUnique(prev: Conversation[], next: Conversation[]): Conversation[] {
  const byId = new Map(prev.map((c) => [c.id, c]));
  for (const item of next) byId.set(item.id, item);
  return [...byId.values()];
}
