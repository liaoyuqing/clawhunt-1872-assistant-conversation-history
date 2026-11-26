export type ConversationStatus = "active" | "archived";

export type EntryKind = "workbench" | "miniapp" | "site" | "dashboard" | "other";

export interface Conversation {
  id: string;
  title: string;
  entry: EntryKind;
  status: ConversationStatus;
  lastMessageAt: string;
  messageCount: number;
  createdAt: string;
}

export interface Message {
  id: string;
  seq: number;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface ConversationPage {
  items: Conversation[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface ListQuery {
  q?: string;
  entry?: EntryKind | "";
  from?: string;
  to?: string;
  page?: number;
}

export type HistoryGroupKey = "today" | "last7" | "earlier";

export interface HistoryGroup {
  key: HistoryGroupKey;
  label: string;
  items: Conversation[];
}
