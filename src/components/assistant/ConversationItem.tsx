import { useEffect, useRef, useState } from "react";
import { MessagePlugin } from "tdesign-react";
import type { Conversation } from "../../lib/types";
import { needsPermissionNotice } from "../../lib/grouping";

export const TITLE_MAX = 30;

export interface ConversationItemProps {
  conversation: Conversation;
  now: Date;
  active: boolean;
  onOpen(conversation: Conversation): void;
  onRename(id: string, title: string): Promise<void>;
  onArchive(id: string): void;
  onDelete(id: string): void;
}

export function ConversationItem({
  conversation,
  now,
  active,
  onOpen,
  onRename,
  onArchive,
  onDelete,
}: ConversationItemProps) {
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState(conversation.title);
  const [invalid, setInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [editing]);

  const trimmed = draft.trim();
  const tooLong = trimmed.length > TITLE_MAX;
  const empty = trimmed.length === 0;

  async function commit() {
    if (empty || tooLong) {
      setInvalid(true);
      return;
    }
    setEditing(false);
    setInvalid(false);
    try {
      await onRename(conversation.id, trimmed);
    } catch {
      setDraft(conversation.title);
    }
  }

  function cancel() {
    setDraft(conversation.title);
    setEditing(false);
    setInvalid(false);
  }

  const oldNotice = needsPermissionNotice(new Date(conversation.lastMessageAt), now);

  if (editing) {
    return (
      <li className="conv-item conv-item--editing" data-testid="conv-item-editing">
        <input
          ref={inputRef}
          aria-label="会话标题"
          className={
            invalid || tooLong ? "conv-title-input conv-title-input--invalid" : "conv-title-input"
          }
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setInvalid(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") void commit();
            if (e.key === "Escape") cancel();
          }}
        />
        <span className={tooLong ? "conv-counter conv-counter--invalid" : "conv-counter"}>
          {trimmed.length}/{TITLE_MAX}
          {tooLong ? " 超出 30 字，未提交" : ""}
        </span>
        <button type="button" className="conv-mini-btn" onClick={() => void commit()}>
          保存
        </button>
        <button type="button" className="conv-mini-btn" onClick={cancel}>
          取消
        </button>
      </li>
    );
  }

  return (
    <li
      className={active ? "conv-item conv-item--active" : "conv-item"}
      data-testid="conv-item"
      data-conv-id={conversation.id}
    >
      <button
        type="button"
        className="conv-open"
        onClick={() => {
          if (oldNotice) {
            MessagePlugin.info("将按你当前的权限重新回答");
          }
          onOpen(conversation);
        }}
        title={conversation.title}
      >
        <span className="conv-title">{conversation.title}</span>
        <span className="conv-meta">
          {formatWhen(conversation.lastMessageAt)} · {conversation.messageCount} 条
        </span>
      </button>

      <div className="conv-actions">
        <button
          type="button"
          className="conv-more"
          aria-label="更多操作"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          ⋯
        </button>
        {menuOpen ? (
          <ul className="conv-menu" role="menu">
            <li>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setEditing(true);
                }}
              >
                重命名
              </button>
            </li>
            <li>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onArchive(conversation.id);
                }}
              >
                归档
              </button>
            </li>
            <li>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onDelete(conversation.id);
                }}
              >
                删除
              </button>
            </li>
          </ul>
        ) : null}
      </div>
    </li>
  );
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return hh + ":" + mm;
}
