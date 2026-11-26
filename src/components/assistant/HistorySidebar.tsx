import { useEffect, useMemo, useState } from "react";
import { Input, Loading, MessagePlugin } from "tdesign-react";
import type { AssistantApi } from "../../lib/api";
import { useConversations } from "../../hooks/useConversations";
import { GROUP_LABELS, groupConversations } from "../../lib/grouping";
import type { Conversation } from "../../lib/types";
import { ConversationItem } from "./ConversationItem";

const COLLAPSE_KEY = "assistant.history.collapsed";

export interface HistorySidebarProps {
  api: AssistantApi;
  now?: Date;
  activeId?: string | null;
  onOpen(conversation: Conversation): void;
}

export function HistorySidebar({ api, now = new Date(), activeId = null, onOpen }: HistorySidebarProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_KEY) === "1";
    } catch {
      return false;
    }
  });

  const conv = useConversations(api);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* storage disabled — collapse still works for this session */
    }
  }, [collapsed]);

  const groups = useMemo(() => groupConversations(conv.items, now), [conv.items, now]);
  const searching = Boolean(conv.query.q);

  function confirmDelete(id: string) {
    const target = conv.items.find((c) => c.id === id);
    const ok = window.confirm(
      "删除后该会话仅从你的列表移除，审计仍可查。确定删除「" + (target?.title ?? "") + "」？"
    );
    if (!ok) return;
    void conv.remove(id).catch(() => MessagePlugin.error("删除失败，请稍后重试"));
  }

  if (collapsed) {
    return (
      <aside className="history history--collapsed" data-testid="history-sidebar">
        <button
          type="button"
          className="history-toggle"
          aria-label="展开历史会话"
          data-testid="history-expand"
          onClick={() => setCollapsed(false)}
        >
          ☰
        </button>
      </aside>
    );
  }

  return (
    <aside className="history" data-testid="history-sidebar">
      <header className="history-head">
        <h2>历史会话</h2>
        <button
          type="button"
          className="history-toggle"
          aria-label="收起历史会话"
          data-testid="history-collapse"
          onClick={() => setCollapsed(true)}
        >
          «
        </button>
      </header>

      <div className="history-search">
        <Input
          placeholder="搜索标题"
          clearable
          onChange={(value) => conv.setKeyword(String(value))}
        />
      </div>

      {conv.error ? <div className="history-error">{conv.error}</div> : null}
      {conv.loading && conv.items.length === 0 ? <Loading size="small" /> : null}

      {groups.length === 0 && !conv.loading ? (
        <p className="history-empty" data-testid="history-empty">
          暂无历史会话，从右侧输入框开始第一次对话。
        </p>
      ) : null}

      {searching ? (
        <div className="history-search-result" data-testid="history-search-result">
          搜索结果 {conv.total} 条
        </div>
      ) : null}

      <div className="history-groups">
        {groups.map((group) => (
          <section key={group.key} className="history-group" data-testid={"group-" + group.key}>
            <h3 className="history-group-title">
              <span>{group.label}</span>
              <span className="history-group-count">{group.items.length}</span>
            </h3>
            <ul className="conv-list">
              {group.items.map((item) => (
                <ConversationItem
                  key={item.id}
                  conversation={item}
                  now={now}
                  active={item.id === activeId}
                  onOpen={onOpen}
                  onRename={conv.rename}
                  onArchive={(id) => {
                    void conv.archive(id).catch(() => MessagePlugin.error("归档失败"));
                  }}
                  onDelete={confirmDelete}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {conv.hasMore ? (
        <button type="button" className="history-more" onClick={conv.loadMore}>
          加载更多
        </button>
      ) : null}

      <footer className="history-foot">
        <span data-testid="history-total">共 {conv.total} 个会话</span>
      </footer>
    </aside>
  );
}

export { GROUP_LABELS };
