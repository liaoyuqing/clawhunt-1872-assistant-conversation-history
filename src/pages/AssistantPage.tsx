import { useMemo, useState } from "react";
import { Button, MessagePlugin } from "tdesign-react";
import { HistorySidebar } from "../components/assistant/HistorySidebar";
import { createMockApi } from "../mocks/mockApi";
import type { Conversation } from "../lib/types";
import { needsPermissionNotice } from "../lib/grouping";

/** The dev shell always uses the in-memory API; the real shell injects HTTP. */
const api = createMockApi();

export function AssistantPage() {
  const [active, setActive] = useState<Conversation | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);

  function open(conversation: Conversation) {
    setActive(conversation);
    if (needsPermissionNotice(new Date(conversation.lastMessageAt), now)) {
      setNotice("将按你当前的权限重新回答");
    } else {
      setNotice(null);
    }
  }

  return (
    <div className="app-shell">
      <HistorySidebar api={api} now={now} activeId={active?.id ?? null} onOpen={open} />

      <main className="chat-pane">
        <header className="chat-head">
          <h1>{active ? active.title : "员工 AI 助手"}</h1>
          <span className="chat-sub">会话历史 · 仅本人可见</span>
        </header>

        {notice ? (
          <div className="chat-notice" data-testid="permission-notice">
            {notice}
          </div>
        ) : null}

        <div className="chat-body">
          {active ? (
            <p className="chat-placeholder">
              已加载历史会话「{active.title}」，可以继续提问。
            </p>
          ) : (
            <p className="chat-placeholder">
              左侧选择一条历史会话继续对话，或直接开始新的提问。
            </p>
          )}
        </div>

        <footer className="chat-input">
          <input aria-label="提问" placeholder="输入你的问题…" />
          <Button
            theme="primary"
            onClick={() => MessagePlugin.info("这是历史会话模块的演示壳，提问链路由另一工单接入")}
          >
            发送
          </Button>
        </footer>
      </main>
    </div>
  );
}
