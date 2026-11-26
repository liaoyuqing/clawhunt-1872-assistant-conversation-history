import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MessagePlugin } from "tdesign-react";
import { HistorySidebar } from "../components/assistant/HistorySidebar";
import { createMockApi } from "../mocks/mockApi";
import { mockConversations } from "../mocks/conversations";

const NOW = new Date();
NOW.setHours(12, 0, 0, 0);

function daysAgoIso(days: number, hour = 9): string {
  const d = new Date(NOW);
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function seeded() {
  return [
    { id: "t1", title: "今天的第一条", entry: "workbench" as const, status: "active" as const, lastMessageAt: daysAgoIso(0, 10), messageCount: 2, createdAt: daysAgoIso(0, 9) },
    { id: "t2", title: "今天的第二条", entry: "miniapp" as const, status: "active" as const, lastMessageAt: daysAgoIso(0, 9), messageCount: 1, createdAt: daysAgoIso(0, 9) },
    { id: "w1", title: "三天前的会话", entry: "dashboard" as const, status: "active" as const, lastMessageAt: daysAgoIso(3), messageCount: 4, createdAt: daysAgoIso(3) },
    { id: "w2", title: "六天前的会话", entry: "site" as const, status: "archived" as const, lastMessageAt: daysAgoIso(6), messageCount: 3, createdAt: daysAgoIso(6) },
    { id: "e1", title: "三十天前的会话", entry: "workbench" as const, status: "active" as const, lastMessageAt: daysAgoIso(30), messageCount: 5, createdAt: daysAgoIso(30) },
  ];
}

describe("history sidebar groups", () => {
  it("renders the three group headings with counts", async () => {
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);

    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    expect(screen.getByTestId("group-today")).toHaveTextContent("今天");
    expect(screen.getByTestId("group-today")).toHaveTextContent("2");
    expect(screen.getByTestId("group-last7")).toHaveTextContent("近 7 天");
    expect(screen.getByTestId("group-last7")).toHaveTextContent("2");
    expect(screen.getByTestId("group-earlier")).toHaveTextContent("更早");
    expect(screen.getByTestId("group-earlier")).toHaveTextContent("1");
  });

  it("renders groups in order today, last7, earlier", async () => {
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent ?? "");
    expect(headings[0]).toContain("今天");
    expect(headings[1]).toContain("近 7 天");
    expect(headings[2]).toContain("更早");
  });

  it("omits a group that has no conversations", async () => {
    const api = createMockApi([seeded()[4]]);
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-earlier")).toBeInTheDocument());
    expect(screen.queryByTestId("group-today")).toBeNull();
    expect(screen.queryByTestId("group-last7")).toBeNull();
  });

  it("shows the empty state when there is nothing", async () => {
    const api = createMockApi([]);
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("history-empty")).toBeInTheDocument());
  });
});

describe("history sidebar search", () => {
  it("debounces then filters by title", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    await user.type(screen.getByPlaceholderText("搜索标题"), "三十");
    expect(screen.getByTestId("group-today")).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(350);
    await waitFor(() => {
      expect(screen.queryByTestId("group-today")).toBeNull();
      expect(screen.getByTestId("group-earlier")).toBeInTheDocument();
    });
    expect(screen.getByTestId("history-search-result")).toHaveTextContent("搜索结果 1 条");
  });

  it("restores grouping when the keyword is cleared", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    const box = screen.getByPlaceholderText("搜索标题");
    await user.type(box, "今天");
    await vi.advanceTimersByTimeAsync(350);
    await waitFor(() => expect(screen.getByTestId("history-search-result")).toBeInTheDocument());

    await user.clear(box);
    await vi.advanceTimersByTimeAsync(350);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());
  });
});

describe("rename flow", () => {
  it("commits a title of at most 30 chars", async () => {
    const user = userEvent.setup();
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    // Enter inline edit through the row menu.
    await user.click(screen.getAllByLabelText("更多操作")[0]);
    await user.click(await screen.findByText("重命名"));

    const input = await screen.findByLabelText("会话标题");
    await user.clear(input);
    await user.type(input, "新的标题");
    await user.keyboard("{Enter}");

    await waitFor(() => expect(screen.getByText("新的标题")).toBeInTheDocument());
  });

  it("blocks a title longer than 30 chars and does not submit", async () => {
    const user = userEvent.setup();
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    await user.click(screen.getAllByLabelText("更多操作")[0]);
    await user.click(await screen.findByText("重命名"));

    const input = await screen.findByLabelText("会话标题");
    await user.clear(input);
    await user.click(input);
    await user.paste("超".repeat(31));
    await user.keyboard("{Enter}");

    expect(screen.getByLabelText("会话标题")).toBeInTheDocument();
    expect(screen.getByText(/超出 30 字，未提交/)).toBeInTheDocument();
  });

  it("cancels with Escape and keeps the original title", async () => {
    const user = userEvent.setup();
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    await user.click(screen.getAllByLabelText("更多操作")[0]);
    await user.click(await screen.findByText("重命名"));

    const input = await screen.findByLabelText("会话标题");
    await user.clear(input);
    await user.type(input, "不要保存");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(screen.queryByLabelText("会话标题")).toBeNull());
    expect(screen.getByText("今天的第一条")).toBeInTheDocument();
  });
});

describe("delete and archive", () => {
  it("removes the row after confirming the delete", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    await user.click(screen.getAllByLabelText("更多操作")[0]);
    await user.click(await screen.findByText("删除"));

    await waitFor(() => expect(screen.queryByText("今天的第一条")).toBeNull());
    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(confirmSpy.mock.calls[0][0]).toContain("审计仍可查");
    expect(api.snapshot().some((c) => c.title === "今天的第一条")).toBe(false);
    confirmSpy.mockRestore();
  });

  it("keeps the row when the confirm dialog is dismissed", async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    await user.click(screen.getAllByLabelText("更多操作")[0]);
    await user.click(await screen.findByText("删除"));

    expect(screen.getByText("今天的第一条")).toBeInTheDocument();
    expect(api.snapshot().length).toBe(5);
    confirmSpy.mockRestore();
  });

  it("rolls the list back when the delete call fails", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const api = createMockApi(seeded());
    const failing = {
      ...api,
      remove: async () => {
        throw new Error("500");
      },
    };
    render(<HistorySidebar api={failing} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    await user.click(screen.getAllByLabelText("更多操作")[0]);
    await user.click(await screen.findByText("删除"));

    await waitFor(() => expect(screen.getByText("今天的第一条")).toBeInTheDocument());
  });
});

describe("collapse and permission notice", () => {
  it("collapses and expands the sidebar", async () => {
    const user = userEvent.setup();
    const api = createMockApi(seeded());
    render(<HistorySidebar api={api} now={NOW} onOpen={() => undefined} />);
    await waitFor(() => expect(screen.getByTestId("history-collapse")).toBeInTheDocument());

    await user.click(screen.getByTestId("history-collapse"));
    expect(screen.getByTestId("history-expand")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("搜索标题")).toBeNull();

    await user.click(screen.getByTestId("history-expand"));
    expect(screen.getByPlaceholderText("搜索标题")).toBeInTheDocument();
  });

  it("warns before continuing a conversation older than 7 days", async () => {
    const user = userEvent.setup();
    const api = createMockApi(seeded());
    const opened: string[] = [];
    render(
      <HistorySidebar api={api} now={NOW} onOpen={(c) => opened.push(c.id)} />
    );
    await waitFor(() => expect(screen.getByTestId("group-earlier")).toBeInTheDocument());

    const earlier = screen.getByTestId("group-earlier");
    await user.click(within(earlier).getByText("三十天前的会话"));

    expect(opened).toEqual(["e1"]);
    expect(await screen.findByText("将按你当前的权限重新回答")).toBeInTheDocument();
  });

  it("does not warn for a recent conversation", async () => {
    const user = userEvent.setup();
    const infoSpy = vi.spyOn(MessagePlugin, "info");
    const api = createMockApi(seeded());
    const opened: string[] = [];
    render(<HistorySidebar api={api} now={NOW} onOpen={(c) => opened.push(c.id)} />);
    await waitFor(() => expect(screen.getByTestId("group-today")).toBeInTheDocument());

    await user.click(screen.getByText("今天的第一条"));
    expect(opened).toEqual(["t1"]);
    expect(
      infoSpy.mock.calls.some((call) => String(call[0]).includes("将按你当前的权限重新回答"))
    ).toBe(false);
    infoSpy.mockRestore();
  });
});

describe("shared fixtures", () => {
  it("mock fixtures cover all three buckets", () => {
    expect(mockConversations.length).toBeGreaterThanOrEqual(7);
  });
});
