import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Modal } from "../../overlay/Modal";
import { SqlSessionDetail } from "./SqlSessionDetail";
import type { SqlSessionDetailData } from "./sql-session";
import { sqlSessionDetail, sqlSessionProcess } from "./sql-session.fixtures";

const GIB = 1024 ** 3;
const live = () => screen.getByRole("switch", { name: "Live" });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function track(loadDetail: () => Promise<SqlSessionDetailData>, props: { pollMs?: number; maxSamples?: number } = {}) {
  const view = render(<SqlSessionDetail process={sqlSessionProcess} loadDetail={loadDetail} {...props} />);
  await act(async () => {
    fireEvent.click(live());
  });
  return view;
}

/** A loader returning a growing tempdb: 1 GiB, 2 GiB, ... one sample per call, 15 s apart. */
function growing(overrides: (n: number) => Parameters<typeof sqlSessionDetail>[0] = () => ({})) {
  let n = 0;
  return vi.fn(async () => {
    const call = n++;
    return sqlSessionDetail({ at: call * 15, userBytes: (call + 1) * GIB, ...overrides(call) });
  });
}

describe("SqlSessionDetail", () => {
  it("shows the session, its properties, state and SQL, and loads nothing while Live is off", async () => {
    const loadDetail = vi.fn();
    render(<SqlSessionDetail process={sqlSessionProcess} loadDetail={loadDetail} />);
    await advance(30_000);

    expect(screen.getByText("76")).toBeInTheDocument();
    expect(screen.getByText("svc@db-1")).toBeInTheDocument();
    expect(screen.getByText("blocked by 12")).toBeInTheDocument();
    expect(screen.getByText("LCK_M_S (2.0s)")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Properties" })).getByText("tenant_x")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "State" })).getByText("suspended")).toBeInTheDocument();
    expect(live()).not.toBeChecked();
    expect(loadDetail).not.toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: "TempDB" })).not.toBeInTheDocument();
  });

  it("puts the Live switch and copy-all in the dialog header", () => {
    render(
      <Modal open onClose={vi.fn()} title="Session 76">
        <SqlSessionDetail process={sqlSessionProcess} loadDetail={vi.fn()} />
      </Modal>,
    );
    const dialog = screen.getByRole("dialog", { name: "Session 76" });
    const body = dialog.querySelector("[data-slot=modal-body]");
    for (const control of [live(), screen.getByRole("button", { name: "Copy all details and SQL" })]) {
      expect(dialog).toContainElement(control);
      expect(body).not.toContainElement(control);
    }
  });

  it("updates State from each sample while live and returns to the listed values when switched off", async () => {
    await track(growing());
    const state = screen.getByRole("region", { name: "State" });
    expect(within(state).getByText("DELETE")).toBeInTheDocument();
    expect(within(state).getByText("1000000")).toBeInTheDocument();
    await advance(5000);
    expect(within(state).getByText("1750000")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(live());
    });
    expect(within(state).getByText("SELECT")).toBeInTheDocument();
    expect(within(state).getByText("42")).toBeInTheDocument();
  });

  it("graphs tempdb, log, CPU and reads over the samples", async () => {
    await track(growing());
    await advance(5000);
    for (const name of ["TempDB", "Transaction log", "CPU time", "Logical reads"]) {
      expect(within(screen.getByRole("region", { name })).getByRole("img", { name: /over 2 points/ })).toBeInTheDocument();
    }
  });

  it("copies the session ID, login, database and SQL, and all details in one go", async () => {
    const written: string[] = [];
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (text: string) => void written.push(text) } });
    render(<SqlSessionDetail process={sqlSessionProcess} loadDetail={vi.fn()} />);
    const buttons = screen.getAllByRole("button", { name: /^Copy/ });
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Copy all details and SQL",
      "Copy session ID",
      "Copy Login", "Copy Database",
      "Copy SQL",
    ]);
    for (const button of buttons) await act(async () => button.click());

    expect(written[0]).toContain("Session: 76\nBlocked by: 12\nLogin: svc");
    expect(written[0]!.endsWith("\n\nSELECT *\nFROM AsPolicy")).toBe(true);
    expect(written.slice(1)).toEqual(["76", "svc", "tenant_x", sqlSessionProcess.sql]);
  });

  it("polls loadDetail at pollMs once live and stops when switched off", async () => {
    const loadDetail = growing();
    await track(loadDetail, { pollMs: 5000 });
    expect(loadDetail).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(loadDetail).toHaveBeenCalledTimes(2);
    await advance(10_000);
    expect(loadDetail).toHaveBeenCalledTimes(4);

    await act(async () => {
      fireEvent.click(live());
    });
    await advance(30_000);
    expect(loadDetail).toHaveBeenCalledTimes(4);
    expect(screen.queryByRole("region", { name: "TempDB" })).not.toBeInTheDocument();
  });

  it("stops polling on unmount", async () => {
    const loadDetail = growing();
    const { unmount } = await track(loadDetail);
    unmount();
    await advance(30_000);
    expect(loadDetail).toHaveBeenCalledTimes(1);
  });

  it("keeps at most maxSamples in the tracking buffer", async () => {
    await track(growing(), { maxSamples: 3 });
    await advance(5000 * 6);
    expect(screen.getByRole("region", { name: "TempDB" })).toHaveAttribute("data-samples", "3");
  });

  it("shows total TempDB, and its growth once two samples span time", async () => {
    await track(growing());
    const tempdb = screen.getByRole("region", { name: "TempDB" });
    expect(tempdb.firstChild).toHaveTextContent(/^TempDB1 GB$/);

    await advance(5000);
    expect(tempdb.firstChild).toHaveTextContent(/^TempDB2 GB \(\+4 GB\/min\)$/);
  });

  it("shows each database's transaction and log file fill", async () => {
    await track(growing());
    const log = screen.getByRole("region", { name: "Transactions by database" });
    expect(within(log).getByText("AsActivity")).toBeInTheDocument();
    expect(within(log).getByText("active")).toBeInTheDocument();
    expect(within(log).getByText("2 GB of 3 GB reserved")).toBeInTheDocument();
    expect(within(log).getByText("ACTIVE_TRANSACTION")).toBeInTheDocument();
    expect(within(log).getByText("FULL")).toBeInTheDocument();
    expect(within(log).getByText("2 min")).toBeInTheDocument();
    const bar = within(log).getByRole("progressbar", { name: "AsActivity log file used" });
    expect(bar).toHaveAttribute("aria-valuenow", String(2 * GIB));
    expect(bar).toHaveAttribute("aria-valuemax", String(10 * GIB));
  });

  it("shows the Undo section only while the session is rolling back", async () => {
    const loadDetail = growing((n) => (n === 0 ? {} : { rollback: true, percentComplete: 40, estimatedRemainingMs: 90_000 }));
    await track(loadDetail);
    expect(screen.queryByRole("region", { name: "Undo" })).not.toBeInTheDocument();

    await advance(5000);
    const undo = screen.getByRole("region", { name: "Undo" });
    expect(within(undo).getByRole("progressbar", { name: "Rollback progress" })).toHaveAttribute("aria-valuenow", "40");
    expect(within(undo).getByText("40.0% complete")).toBeInTheDocument();
    expect(within(undo).getByText("about 1.5 min left (server estimate)")).toBeInTheDocument();
  });

  it("labels a rollback time derived from falling log use as an estimate", async () => {
    await track(growing((n) => ({ rollback: true, logUsedBytes: (10 - n) * GIB })));
    await advance(5000);
    const undo = screen.getByRole("region", { name: "Undo" });
    expect(within(undo).getByText(/estimate from log use/)).toBeInTheDocument();
  });

  it("reports a loadDetail failure without losing the details and recovers on the next poll", async () => {
    let calls = 0;
    const loadDetail = vi.fn(async () => {
      if (calls++ === 0) throw new Error("VIEW SERVER STATE permission was denied");
      return sqlSessionDetail();
    });
    await track(loadDetail);

    expect(screen.getByRole("alert")).toHaveTextContent("VIEW SERVER STATE permission was denied");
    expect(screen.getByText("svc@db-1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy all details and SQL" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy Login" })).toBeInTheDocument();
    expect(live()).toBeChecked();
    expect(screen.queryByRole("region", { name: "TempDB" })).not.toBeInTheDocument();

    await advance(5000);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "TempDB" })).toBeInTheDocument();
  });

  it("includes the tracked values in the copy-all text", async () => {
    const written: string[] = [];
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText: async (text: string) => void written.push(text) } });
    await track(growing());
    await act(async () => screen.getByRole("button", { name: "Copy all details and SQL" }).click());
    expect(written[0]).toContain("TempDB: user 1 GB, internal 0 B, total 1 GB");
    expect(written[0]).toContain("Log AsActivity: transaction 9001 active");
  });
});
