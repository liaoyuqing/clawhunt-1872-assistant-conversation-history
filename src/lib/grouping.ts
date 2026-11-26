import type { Conversation, HistoryGroup, HistoryGroupKey } from "./types";

const DAY_MS = 86_400_000;

/** Local midnight of the given instant. */
export function startOfDay(value: Date): Date {
  const d = new Date(value);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Whole natural days between the conversation's day and today.
 * 0 = today, 1 = yesterday, 7 = seven days ago.
 */
export function dayDiff(lastMessageAt: Date, now: Date): number {
  const a = startOfDay(lastMessageAt).getTime();
  const b = startOfDay(now).getTime();
  return Math.round((b - a) / DAY_MS);
}

export function bucketOf(lastMessageAt: Date, now: Date): HistoryGroupKey {
  const diff = dayDiff(lastMessageAt, now);
  if (diff <= 0) return "today";
  if (diff <= 7) return "last7";
  return "earlier";
}

export const GROUP_LABELS: Record<HistoryGroupKey, string> = {
  today: "今天",
  last7: "近 7 天",
  earlier: "更早",
};

export const GROUP_ORDER: HistoryGroupKey[] = ["today", "last7", "earlier"];

/**
 * Groups are always computed on natural-day boundaries in the viewer's local
 * time zone, never with a rolling 7*86400000 window: a rolling window shifts a
 * conversation between "近 7 天" and "更早" as the clock advances.
 */
export function groupConversations(
  items: Conversation[],
  now: Date
): HistoryGroup[] {
  const buckets: Record<HistoryGroupKey, Conversation[]> = {
    today: [],
    last7: [],
    earlier: [],
  };

  for (const item of items) {
    buckets[bucketOf(new Date(item.lastMessageAt), now)].push(item);
  }

  for (const key of GROUP_ORDER) {
    buckets[key].sort(
      (a, b) =>
        new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
  }

  return GROUP_ORDER.filter((key) => buckets[key].length > 0).map((key) => ({
    key,
    label: GROUP_LABELS[key],
    items: buckets[key],
  }));
}

/** Continuing a conversation older than 7 natural days needs a permission notice. */
export function needsPermissionNotice(lastMessageAt: Date, now: Date): boolean {
  return dayDiff(lastMessageAt, now) > 7;
}
