import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TaskProgress } from "./TaskProgress";
import { bucketTasks, taskSegments } from "./task-status";
import type { TaskSnapshot } from "./TaskSnapshot";

vi.mock("./TimeseriesGauge", () => ({
  TimeseriesGauge: ({ title }: { title: string }) => <span>{title} gauge</span>,
}));

const RUN: TaskSnapshot[] = [
  {
    id: "fix-run",
    name: "fix-run",
    type: "group",
    status: "running",
    groupId: "g1",
    kind: "sql-fix",
    total: 4,
    completed: 1,
    failed: 1,
    running: 1,
  },
  { id: "t1", name: "rebuild idx_a", type: "task", groupId: "g1", status: "success", startedAt: "2026-10-15T07:00:00Z", finishedAt: "2026-10-15T07:00:01.200Z" },
  {
    id: "t2",
    name: "update stats",
    type: "task",
    groupId: "g1",
    status: "failed",
    error: "timeout",
    logs: [{ seq: 1, level: "error", message: "boom", time: "2026-10-15T07:00:00Z" }],
  },
  { id: "t3", name: "reorg idx_b", type: "task", groupId: "g1", status: "running" },
  { id: "t4", name: "update all stats", type: "task", groupId: "g1", status: "pending" },
];

describe("bucketTasks", () => {
  it("tallies child tasks by status bucket", () => {
    const counts = bucketTasks(RUN.filter((s) => s.type === "task"));
    expect(counts).toEqual({ ok: 1, warn: 0, fail: 1, run: 1, pending: 1, canceled: 0 });
  });
});

describe("taskSegments", () => {
  it("emits terminal, active, canceled, and unstarted segments in canonical order", () => {
    const segs = taskSegments({ ok: 2, warn: 0, fail: 1, run: 3, pending: 4 });
    expect(segs.map((s) => [s.label, s.count])).toEqual([
      ["passed", 2],
      ["warnings", 0],
      ["failed", 1],
      ["running", 3],
      ["pending", 4],
      ["canceled", 0],
      ["unstarted", 0],
    ]);
  });
});

it("retains aggregate progress when only one child snapshot has arrived", () => {
  render(<TaskProgress snapshots={RUN.slice(0, 2)} />);
  expect(screen.getByText("1/4")).toBeInTheDocument();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "4");
});

describe("TaskProgress", () => {
  it("renders the group, child tasks, and a progressbar reflecting counts", () => {
    render(<TaskProgress snapshots={RUN} />);

    expect(screen.getByText("fix-run")).toBeInTheDocument();
    expect(screen.getByText("rebuild idx_a")).toBeInTheDocument();
    expect(screen.getByText("update stats")).toBeInTheDocument();
    // Failed task surfaces its error inline.
    expect(screen.getByText("timeout")).toBeInTheDocument();

    // Progress bar aria-valuenow = sum of segment counts = the 4 child tasks.
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "4");
    expect(bar).toHaveAttribute("aria-valuemax", "4");
  });

  it("truncates a task error instead of its name and keeps the header row unwrapped", () => {
    render(<TaskProgress snapshots={RUN} />);

    const name = screen.getByText("update stats");
    expect(name).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(screen.getByText("timeout")).toHaveClass("min-w-0", "flex-1", "truncate");
    expect(name.parentElement?.parentElement).not.toHaveClass("flex-wrap");
  });

  it("counts canceled child tasks as completed in group progress", () => {
    const snapshots: TaskSnapshot[] = [
      { id: "group", name: "stopped run", type: "group", status: "canceled", groupId: "group", total: 2 },
      { id: "done", name: "completed step", type: "task", status: "success", groupId: "group" },
      { id: "stopped", name: "canceled step", type: "task", status: "canceled", groupId: "group" },
    ];

    render(<TaskProgress snapshots={snapshots} />);

    expect(screen.getByText("2/2")).toBeInTheDocument();
  });

  it("keeps recent completed tasks and earliest pending tasks visible when the group is collapsed", () => {
    const group: TaskSnapshot = { id: "run", groupId: "run", name: "Run", type: "group", status: "running" };
    const statuses = [
      "success", "success", "success", "success", "success", "success",
      "warning", "failed", "running",
      "pending", "pending", "pending", "pending",
    ];
    const tasks: TaskSnapshot[] = statuses.map((status, index) => ({
      id: `task-${index}`,
      name: `${status} ${index}`,
      type: "task",
      groupId: group.id,
      status,
    }));
    render(<TaskProgress snapshots={[group, ...tasks]} />);
    const visibleNames = () =>
      screen.queryAllByText(/^(success|warning|failed|running|pending) \d+$/)
        .map((element) => element.textContent);
    const collapsed = [
      "success 1", "success 2", "success 3", "success 4", "success 5",
      "warning 6", "failed 7", "running 8", "pending 9", "pending 10", "pending 11",
    ];

    expect(visibleNames()).toEqual(collapsed);
    fireEvent.click(screen.getByRole("button", { name: "... 2 more tasks" }));
    expect(visibleNames()).toEqual(tasks.map((task) => task.name));
    fireEvent.click(screen.getByRole("button", { name: "▲ collapse" }));
    expect(visibleNames()).toEqual(collapsed);
  });

  it.each([
    { status: "running", rows: ["Render facet pdf: index.tsx"], count: "0/1", shown: undefined },
    { status: "failed", rows: ["Render report", "Render facet pdf: index.tsx"], count: "1/2", shown: "1/2" },
  ])("leaves a managed run's own $status task out unless it failed", ({ status, rows, count, shown }) => {
    const snapshots: TaskSnapshot[] = [
      { id: "run", name: "Render report", type: "group", status: "running", groupId: "run", kind: "facet-report", total: 2, running: 2 },
      { id: "run-task", name: "Render report", type: "task", groupId: "run", status },
      { id: "facet", name: "Render facet pdf: index.tsx", type: "task", groupId: "run", status: "running" },
    ];

    const { container } = render(<TaskProgress snapshots={snapshots} />);

    const names = [...container.querySelectorAll("span.whitespace-nowrap.shrink-0")].map((el) => el.textContent);
    // A lone remaining task carries its own status, so the group omits the duplicate count.
    expect({ rows: names, count: screen.queryByText(count)?.textContent }).toEqual({ rows, count: shown });
  });

  it.each([
    { done: 31, total: 120, percent: 26 },
    { done: 268, total: 269, percent: 99 },
    { done: 269, total: 269, percent: 100 },
  ])("renders $done/$total as $percent% with a description and progress bar", ({ done, total, percent }) => {
    const snapshots: TaskSnapshot[] = [
      { id: "g", name: "ast all", type: "group", status: "running", groupId: "g", total: 2, running: 1 },
      {
        id: "p1",
        name: "transactions",
        type: "task",
        groupId: "g",
        status: "running",
        description: "emitting FooBar",
        progress: done,
        maxValue: total,
      },
      { id: "p2", name: "finalize", type: "task", groupId: "g", status: "pending" },
    ];
    render(<TaskProgress snapshots={snapshots} />);

    expect(screen.getByText("emitting FooBar")).toBeInTheDocument();
    expect(screen.getByText(`${done}/${total} · ${percent}%`)).toBeInTheDocument();

    const taskBar = screen.getAllByRole("progressbar").find((b) => b.getAttribute("aria-valuemax") === String(total));
    expect(taskBar).toBeDefined();
    expect(taskBar).toHaveAttribute("aria-valuenow", String(done));
  });

  it("renders zero progress when a task reports a known total", () => {
    const snapshots: TaskSnapshot[] = [
      { id: "g", name: "ast all", type: "group", status: "running", groupId: "g", total: 1, running: 1 },
      {
        id: "p1",
        name: "transactions",
        type: "task",
        groupId: "g",
        status: "running",
        progress: 0,
        maxValue: 100,
      },
    ];
    render(<TaskProgress snapshots={snapshots} />);

    expect(screen.getByText("0/100 · 0%")).toBeInTheDocument();
    expect(screen.getAllByRole("progressbar").some(bar => bar.getAttribute("aria-valuemax") === "100" && bar.getAttribute("aria-valuenow") === "0")).toBe(true);
  });

  it("shows an empty message when there are no group snapshots", () => {
    render(<TaskProgress snapshots={[]} title="Fixes" />);
    expect(screen.getByText(/no tasks yet/i)).toBeInTheDocument();
  });

  it("surfaces the latest warning message inline without expanding the row", () => {
    const snapshots: TaskSnapshot[] = [
      { id: "g", name: "warn-run", type: "group", status: "warning", groupId: "g", total: 1 },
      {
        id: "w1",
        name: "reorg idx_c",
        type: "task",
        groupId: "g",
        status: "warning",
        logs: [
          { seq: 1, level: "info", message: "starting", time: "2026-10-15T07:00:00Z" },
          { seq: 2, level: "warn", message: "skipped: index already optimal", time: "2026-10-15T07:00:01Z" },
        ],
      },
    ];
    render(<TaskProgress snapshots={snapshots} />);
    // Visible without any click — the warning text is promoted onto the row.
    expect(screen.getByText("skipped: index already optimal")).toBeInTheDocument();
  });

  it("renders captured streams and invokes advertised lifecycle controls", async () => {
    const onControl = vi.fn();
    const snapshots: TaskSnapshot[] = [
      {
        id: "commit",
        name: "Commit changes",
        type: "group",
        status: "running",
        groupId: "commit-1",
        total: 1,
        running: 1,
        controls: ["stop", "restart"],
      },
      {
        id: "command",
        name: "Create commit",
        type: "task",
        status: "running",
        groupId: "commit-1",
        stdout: "staging files\n",
        stderr: "hook warning\n",
      },
    ];
    render(<TaskProgress snapshots={snapshots} onControl={onControl} />);

    const disclosure = screen.getByRole("button", { name: /^Create commit/ });
    const output = document.getElementById(disclosure.getAttribute("aria-controls") ?? "");
    expect(output).toHaveAttribute("hidden");
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(disclosure);
    expect(output).not.toHaveAttribute("hidden");
    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    // stdout leads because it is the first stream the task produced; stderr is
    // one tab away rather than stacked below it.
    expect(screen.getByText("staging files")).toBeInTheDocument();
    expect(screen.queryByText("hook warning")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "stderr" }));
    expect(screen.getByText("hook warning")).toBeInTheDocument();
    expect(disclosure).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(disclosure);
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("hook warning")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    await waitFor(() => expect(onControl).toHaveBeenCalledWith("stop", snapshots[0]));
  });

  it("invokes a child task control without toggling its output", async () => {
    const onTaskControl = vi.fn();
    const snapshots: TaskSnapshot[] = [
      {
        id: "commit",
        name: "Commit gavel",
        type: "group",
        status: "running",
        groupId: "commit-1",
        total: 1,
        running: 1,
      },
      {
        id: "command",
        name: "Commit one.go",
        type: "task",
        status: "running",
        groupId: "commit-1",
        stdout: "staging one.go\n",
        controls: ["stop"],
      },
    ];
    render(<TaskProgress snapshots={snapshots} onTaskControl={onTaskControl} />);

    fireEvent.click(screen.getByRole("button", { name: "Stop Commit one.go" }));

    await waitFor(() => expect(onTaskControl).toHaveBeenCalledWith("stop", snapshots[1], snapshots[0]));
    expect(screen.queryByText("staging one.go")).not.toBeInTheDocument();
  });

  it("collapses a single-task group to the task's own progress and Stop control", async () => {
    const onControl = vi.fn();
    const onTaskControl = vi.fn();
    const group: TaskSnapshot = {
      id: "commit",
      name: "Commit gavel",
      type: "group",
      status: "running",
      groupId: "commit-1",
      total: 1,
      running: 1,
      controls: ["stop", "retry"],
    };
    const task: TaskSnapshot = {
      id: "command",
      name: "Commit 95 files",
      type: "task",
      status: "running",
      groupId: "commit-1",
      controls: ["stop"],
    };
    render(
      <TaskProgress
        snapshots={[group, task]}
        onControl={onControl}
        onTaskControl={onTaskControl}
        isSharedControl={(action) => action === "stop"}
      />,
    );

    expect(screen.queryByText("0/1")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Stop/ }).map((button) => button.getAttribute("aria-label"))).toEqual(["Stop Commit 95 files"]);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(onControl).toHaveBeenCalledWith("retry", group));
  });

  it("keeps the group progress and Stop control when a group has several tasks", () => {
    const snapshots: TaskSnapshot[] = [
      { id: "commit", name: "Commit gavel", type: "group", status: "running", groupId: "commit-1", total: 2, running: 2, controls: ["stop"] },
      { id: "a", name: "Commit a.go", type: "task", status: "running", groupId: "commit-1", controls: ["stop"] },
      { id: "b", name: "Commit b.go", type: "task", status: "running", groupId: "commit-1", controls: ["stop"] },
    ];
    render(<TaskProgress snapshots={snapshots} onControl={vi.fn()} onTaskControl={vi.fn()} />);

    expect(screen.getByText("0/2")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Stop/ }).map((button) => button.getAttribute("aria-label"))).toEqual(["Stop", "Stop Commit a.go", "Stop Commit b.go"]);
  });

  it("renders a Retry control for a failed run and invokes onControl with the retry action", async () => {
    const onControl = vi.fn();
    const snapshots: TaskSnapshot[] = [
      {
        id: "commit",
        name: "Commit failed run",
        type: "group",
        status: "failed",
        groupId: "commit-1",
        total: 1,
        failed: 1,
        controls: ["retry"],
      },
      {
        id: "command",
        name: "Create commit",
        type: "task",
        status: "failed",
        groupId: "commit-1",
        error: "exit status 1",
      },
    ];
    render(<TaskProgress snapshots={snapshots} onControl={onControl} />);

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => expect(onControl).toHaveBeenCalledWith("retry", snapshots[0]));
  });

  describe("copy affordances", () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    beforeEach(() => {
      writeText.mockClear();
      Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    });

    it("copies the whole run, including a failing task's error, from the header", async () => {
      render(<TaskProgress snapshots={RUN} />);

      fireEvent.click(screen.getByRole("button", { name: "Copy" }));

      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
      const copied = writeText.mock.calls[0]?.[0] as string;
      expect(copied).toContain("# fix-run");
      expect(copied).toContain("## update stats");
      // The failing task's error and its log line are the reason to copy at all.
      expect(copied).toContain("error: timeout");
      expect(copied).toContain("error boom");
    });

    it("copies a single task from its row without toggling the row open", async () => {
      const snapshots: TaskSnapshot[] = [
        { id: "g", name: "run", type: "group", status: "running", groupId: "g1", total: 1 },
        {
          id: "t",
          name: "Commit one.go",
          type: "task",
          status: "running",
          groupId: "g1",
          stdout: "staging one.go\n",
        },
      ];
      render(<TaskProgress snapshots={snapshots} />);

      fireEvent.click(screen.getByRole("button", { name: "Copy Commit one.go" }));

      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
      expect(writeText.mock.calls[0]?.[0]).toContain("## Commit one.go");
      expect(screen.queryByText("staging one.go")).not.toBeInTheDocument();
    });

    it("copies which task, run and page a row came from", async () => {
      const title = document.title;
      const url = window.location.href;
      document.title = "Pull request #7";
      window.history.replaceState(null, "", "/pulls/7?step=tests#dev/");
      try {
        render(<TaskProgress snapshots={[
          { id: "g", name: "Compare dev", type: "group", status: "running", groupId: "run-1", kind: "preview", labels: { target: "dev" }, total: 1 },
          { id: "task-9", name: "Read rules", type: "task", status: "running", groupId: "run-1" },
        ]} />);
        fireEvent.click(screen.getByRole("button", { name: "Copy Read rules" }));
        await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
        expect(writeText.mock.calls[0]?.[0]).toBe([
          "## Read rules — running",
          "task: task-9",
          "run: Compare dev · id: run-1 · kind: preview · labels: target=dev",
          `page: Pull request #7 · ${window.location.origin}/pulls/7?step=tests#dev/`,
          "",
        ].join("\n"));
      } finally {
        document.title = title;
        window.history.replaceState(null, "", url);
      }
    });

    it("copies the pasteable shell command line from the exec details' copy button", async () => {
      const snapshots: TaskSnapshot[] = [
        { id: "g", name: "Commit gavel", type: "group", status: "failed", groupId: "g1", total: 1, failed: 1 },
        {
          id: "t",
          name: "Create commit",
          type: "task",
          status: "failed",
          groupId: "g1",
          details: {
            command: "git",
            args: ["commit", "-m", "fix bug"],
            cwd: "/repo path",
            status: "exited",
            exitCode: 1,
          },
        },
      ];
      render(<TaskProgress snapshots={snapshots} />);

      fireEvent.click(screen.getByText("Create commit"));
      fireEvent.click(screen.getByRole("button", { name: "Copy command" }));

      await waitFor(() =>
        expect(writeText).toHaveBeenCalledWith("cd '/repo path' && git commit -m 'fix bug'"),
      );
    });

    it("disables the errors-only item for a run with nothing wrong", () => {
      const snapshots: TaskSnapshot[] = [
        { id: "g", name: "clean", type: "group", status: "success", groupId: "g1", total: 1 },
        { id: "t", name: "step", type: "task", status: "success", groupId: "g1" },
      ];
      render(<TaskProgress snapshots={snapshots} />);

      fireEvent.click(screen.getByRole("button", { name: "More copy options" }));

      expect(screen.getByRole("menuitem", { name: /Copy errors only/ })).toBeDisabled();
      expect(screen.getByRole("menuitem", { name: /Copy as JSON/ })).toBeEnabled();
    });
  });
});
