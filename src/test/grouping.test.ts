import { describe, expect, it } from "vitest";
import {
  bucketOf,
  dayDiff,
  groupConversations,
  needsPermissionNotice,
} from "../lib/grouping";
import type { Conversation } from "../lib/types";

const NOW = new Date("2026-11-26T10:00:00+08:00");

function conv(id: string, daysAgo: number, hour = 9): Conversation {
  const d = new Date(NOW);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return {
    id,
    title: id,
    entry: "workbench",
    status: "active",
    lastMessageAt: d.toISOString(),
    messageCount: 1,
    createdAt: d.toISOString(),
  };
}

describe("natural-day bucketing", () => {
  it("puts same-day conversations in today", () => {
    expect(bucketOf(new Date("2026-11-26T00:01:00+08:00"), NOW)).toBe("today");
    expect(bucketOf(new Date("2026-11-26T23:59:00+08:00"), NOW)).toBe("today");
  });

  it("treats yesterday as last 7 days, not today", () => {
    expect(dayDiff(new Date("2026-11-25T23:59:00+08:00"), NOW)).toBe(1);
    expect(bucketOf(new Date("2026-11-25T23:59:00+08:00"), NOW)).toBe("last7");
  });

  it("keeps exactly 7 days ago inside last 7 days (inclusive edge)", () => {
    expect(dayDiff(new Date("2026-11-19T08:00:00+08:00"), NOW)).toBe(7);
    expect(bucketOf(new Date("2026-11-19T08:00:00+08:00"), NOW)).toBe("last7");
  });

  it("moves 8 days ago into earlier", () => {
    expect(dayDiff(new Date("2026-11-18T23:00:00+08:00"), NOW)).toBe(8);
    expect(bucketOf(new Date("2026-11-18T23:00:00+08:00"), NOW)).toBe("earlier");
  });

  it("does not drift across midnight (no rolling 7*86400000 window)", () => {
    const late = new Date("2026-11-26T23:59:00+08:00");
    const sevenDaysAgo = new Date("2026-11-19T00:30:00+08:00");
    expect(bucketOf(sevenDaysAgo, late)).toBe("last7");
    const nextMorning = new Date("2026-11-27T00:01:00+08:00");
    expect(bucketOf(sevenDaysAgo, nextMorning)).toBe("earlier");
  });
});

describe("groupConversations", () => {
  const items = [
    conv("today-a", 0, 9),
    conv("today-b", 0, 10),
    conv("d3", 3),
    conv("d6", 6),
    conv("d30", 30),
  ];

  it("returns the three groups in fixed order", () => {
    const groups = groupConversations(items, NOW);
    expect(groups.map((g) => g.key)).toEqual(["today", "last7", "earlier"]);
    expect(groups.map((g) => g.label)).toEqual(["今天", "近 7 天", "更早"]);
  });

  it("counts each group", () => {
    const groups = groupConversations(items, NOW);
    expect(groups.map((g) => g.items.length)).toEqual([2, 2, 1]);
  });

  it("sorts within a group by last message, newest first", () => {
    const groups = groupConversations(items, NOW);
    expect(groups[0].items.map((c) => c.id)).toEqual(["today-b", "today-a"]);
  });

  it("omits empty groups", () => {
    const groups = groupConversations([conv("d30", 30)], NOW);
    expect(groups.map((g) => g.key)).toEqual(["earlier"]);
  });

  it("returns nothing for an empty list", () => {
    expect(groupConversations([], NOW)).toEqual([]);
  });
});

describe("permission notice threshold", () => {
  it("does not warn for today", () => {
    expect(needsPermissionNotice(new Date("2026-11-26T08:00:00+08:00"), NOW)).toBe(false);
  });

  it("does not warn at exactly 7 days", () => {
    expect(needsPermissionNotice(new Date("2026-11-19T08:00:00+08:00"), NOW)).toBe(false);
  });

  it("warns beyond 7 days", () => {
    expect(needsPermissionNotice(new Date("2026-11-18T08:00:00+08:00"), NOW)).toBe(true);
  });
});
