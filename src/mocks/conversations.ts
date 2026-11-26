import type { Conversation, Message } from "../lib/types";

/**
 * Fictional fixtures only — no real person or company data.
 * Offsets are anchored on the day the page loads so the demo always contains
 * three populated buckets: today, 3-6 days ago, and more than 7 days ago.
 */
function iso(daysAgo: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export const mockConversations: Conversation[] = [
  {
    id: "c-0001",
    title: "季度会员增长复盘",
    entry: "workbench",
    status: "active",
    lastMessageAt: iso(0, 10, 15),
    messageCount: 8,
    createdAt: iso(0, 9, 50),
  },
  {
    id: "c-0002",
    title: "招商话术的三处修改",
    entry: "miniapp",
    status: "active",
    lastMessageAt: iso(0, 9, 25),
    messageCount: 4,
    createdAt: iso(0, 9, 10),
  },
  {
    id: "c-0003",
    title: "知识库检索命中率偏低",
    entry: "dashboard",
    status: "active",
    lastMessageAt: iso(3, 16, 40),
    messageCount: 12,
    createdAt: iso(3, 16, 2),
  },
  {
    id: "c-0004",
    title: "官网改版的分阶段排期",
    entry: "site",
    status: "archived",
    lastMessageAt: iso(5, 11, 5),
    messageCount: 6,
    createdAt: iso(5, 10, 40),
  },
  {
    id: "c-0005",
    title: "会员权益包的定价口径",
    entry: "workbench",
    status: "active",
    lastMessageAt: iso(6, 14, 22),
    messageCount: 9,
    createdAt: iso(6, 14, 0),
  },
  {
    id: "c-0006",
    title: "上一季度的活动复盘",
    entry: "workbench",
    status: "active",
    lastMessageAt: iso(30, 15, 30),
    messageCount: 15,
    createdAt: iso(30, 14, 55),
  },
  {
    id: "c-0007",
    title: "小程序注册流程的漏斗",
    entry: "miniapp",
    status: "active",
    lastMessageAt: iso(45, 10, 12),
    messageCount: 7,
    createdAt: iso(45, 9, 58),
  },
];

export const mockMessages: Record<string, Message[]> = {
  "c-0001": [
    { id: "m1", seq: 1, role: "user", content: "帮我看下这个季度会员增长的三个关键变化。", createdAt: iso(0, 9, 50) },
    { id: "m2", seq: 2, role: "assistant", content: "本季度新增会员 12 家，主要集中在长三角；续约率 86%。", createdAt: iso(0, 9, 52) },
    { id: "m3", seq: 3, role: "user", content: "续约率相比上季度呢？", createdAt: iso(0, 10, 15) },
  ],
  "c-0003": [
    { id: "m1", seq: 1, role: "user", content: "知识库检索命中率为什么偏低？", createdAt: iso(3, 16, 2) },
    { id: "m2", seq: 2, role: "assistant", content: "近 30 天命中率 71%，低于目标 85%，主要缺口在 SOP 类文档。", createdAt: iso(3, 16, 20) },
  ],
  "c-0006": [
    { id: "m1", seq: 1, role: "user", content: "把上一季度的活动复盘整理成三条结论。", createdAt: iso(30, 14, 55) },
    { id: "m2", seq: 2, role: "assistant", content: "一、到场率 62%；二、复访率 31%；三、转介绍占比 18%。", createdAt: iso(30, 15, 30) },
  ],
};
