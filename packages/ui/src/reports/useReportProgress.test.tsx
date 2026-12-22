import { act, render, renderHook } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseReportProgress,
  useReportProgress,
  type ReportProgress,
  type ReportProgressBase,
} from "./useReportProgress";

type Progress = ReportProgressBase & { cases: Record<string, string[]> };

const validate = (input: Record<string, unknown>) => {
  const { cases } = input;
  if (!cases || typeof cases !== "object" || Array.isArray(cases)) throw new Error("Expected a map of cases.");
  return { version: 1, revision: String(input.revision), cases: cases as Progress["cases"] };
};
const create = (revision: string): Progress => ({ version: 1, revision, cases: {} });
const options = (revision = "rev-a") => ({ storageKey: "test.progress.v1", revision, create, validate });

describe("parseReportProgress", () => {
  const parse = (raw: string, revision = "rev-a") => parseReportProgress(raw, { revision, version: 1, validate });

  it("accepts a matching version and revision", () => {
    expect(parse('{"version":1,"revision":"rev-a","cases":{"a":["x"]}}')).toEqual({
      version: 1,
      revision: "rev-a",
      cases: { a: ["x"] },
    });
  });

  it("rejects invalid JSON, non-objects, and a mismatched version or revision", () => {
    expect(() => parse("{nope")).toThrow(/not valid JSON/);
    expect(() => parse("[]")).toThrow(/JSON object/);
    expect(() => parse('{"version":2,"revision":"rev-a","cases":{}}')).toThrow(/version or revision/);
    expect(() => parse('{"version":1,"revision":"rev-b","cases":{}}')).toThrow(/version or revision/);
  });

  it("surfaces domain validation errors", () => {
    expect(() => parse('{"version":1,"revision":"rev-a","cases":[]}')).toThrow("Expected a map of cases.");
  });
});

describe("useReportProgress", () => {
  beforeEach(() => localStorage.clear());

  it("starts from create() when nothing is stored", () => {
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    expect(result.current.progress).toEqual(create("rev-a"));
    expect(result.current.error).toBe("");
  });

  it("persists under <storageKey>:<revision> and restores it", () => {
    const first = renderHook(() => useReportProgress<Progress>(options()));
    act(() => first.result.current.save((p) => ({ ...p, cases: { a: ["x"] } })));
    expect(JSON.parse(localStorage.getItem("test.progress.v1:rev-a")!)).toEqual({
      version: 1,
      revision: "rev-a",
      cases: { a: ["x"] },
    });
    const second = renderHook(() => useReportProgress<Progress>(options()));
    expect(second.result.current.progress.cases).toEqual({ a: ["x"] });
  });

  it("keeps revisions separate and reloads when the revision changes", () => {
    localStorage.setItem("test.progress.v1:rev-b", '{"version":1,"revision":"rev-b","cases":{"b":[]}}');
    const { result, rerender } = renderHook(({ revision }) => useReportProgress<Progress>(options(revision)), {
      initialProps: { revision: "rev-a" },
    });
    expect(result.current.progress.cases).toEqual({});
    rerender({ revision: "rev-b" });
    expect(result.current.progress).toEqual({ version: 1, revision: "rev-b", cases: { b: [] } });
  });

  it("applies two functional saves made before a rerender", () => {
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    act(() => {
      result.current.save((p) => ({ ...p, cases: { ...p.cases, a: [] } }));
      result.current.save((p) => ({ ...p, cases: { ...p.cases, b: [] } }));
    });
    expect(result.current.progress.cases).toEqual({ a: [], b: [] });
    expect(JSON.parse(localStorage.getItem("test.progress.v1:rev-a")!).cases).toEqual({ a: [], b: [] });
  });

  it("reloads when only the storageKey changes", () => {
    localStorage.setItem("other.progress:rev-a", '{"version":1,"revision":"rev-a","cases":{"o":[]}}');
    const { result, rerender } = renderHook(
      ({ storageKey }) => useReportProgress<Progress>({ ...options(), storageKey }),
      { initialProps: { storageKey: "test.progress.v1" } },
    );
    expect(result.current.progress.cases).toEqual({});
    rerender({ storageKey: "other.progress" });
    expect(result.current.progress.cases).toEqual({ o: [] });
  });

  it("reports a corrupt stored value and falls back to an empty progress", () => {
    localStorage.setItem("test.progress.v1:rev-a", "{nope");
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    expect(result.current.error).toMatch(/Could not restore progress/);
    expect(result.current.progress).toEqual(create("rev-a"));
  });

  it("keeps progress in memory and reports it when storage rejects the write", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    act(() => result.current.save((p) => ({ ...p, cases: { a: [] } })));
    expect(result.current.progress.cases).toEqual({ a: [] });
    expect(result.current.error).toMatch(/only in memory.*quota/);
    spy.mockRestore();
  });

  it("exports the current progress as JSON", () => {
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    act(() => result.current.save((p) => ({ ...p, cases: { a: ["x"] } })));
    expect(JSON.parse(result.current.exportJson())).toEqual({ version: 1, revision: "rev-a", cases: { a: ["x"] } });
  });

  it("imports valid JSON and rejects invalid JSON without touching progress", () => {
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    let ok = false;
    act(() => {
      ok = result.current.importJson('{"version":1,"revision":"rev-a","cases":{"z":["1"]}}');
    });
    expect(ok).toBe(true);
    expect(result.current.progress.cases).toEqual({ z: ["1"] });
    act(() => {
      ok = result.current.importJson('{"version":1,"revision":"rev-other","cases":{}}');
    });
    expect(ok).toBe(false);
    expect(result.current.error).toMatch(/^Import failed\..*version or revision/);
    expect(result.current.progress.cases).toEqual({ z: ["1"] });
  });

  it("reports unreadable files without discarding progress", async () => {
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    const read = vi.spyOn(FileReader.prototype, "readAsText").mockImplementationOnce(() => {
      throw new Error("unreadable");
    });
    try {
      await act(async () => {
        expect(await result.current.importFile(new File([], "p.json"))).toBe(false);
      });
      expect(result.current.error).toContain("unreadable");
      expect(result.current.progress).toEqual(create("rev-a"));
    } finally {
      read.mockRestore();
    }
  });

  it("importFile honours a declined confirmation", async () => {
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    const file = new File(['{"version":1,"revision":"rev-a","cases":{"z":[]}}'], "p.json");
    let ok = true;
    await act(async () => {
      ok = await result.current.importFile(file, { confirm: () => false });
    });
    expect(ok).toBe(false);
    expect(result.current.progress.cases).toEqual({});
    await act(async () => {
      ok = await result.current.importFile(file, { confirm: () => true });
    });
    expect(ok).toBe(true);
    expect(result.current.progress.cases).toEqual({ z: [] });
  });

  it("rejects save, reset and import through callbacks retained from a previous revision", () => {
    const { result, rerender } = renderHook(({ revision }) => useReportProgress<Progress>(options(revision)), {
      initialProps: { revision: "rev-a" },
    });
    const stale = result.current;
    rerender({ revision: "rev-b" });
    let imported = true;
    act(() => {
      stale.save((p) => ({ ...p, cases: { a: [] } }));
      stale.reset();
      imported = stale.importJson('{"version":1,"revision":"rev-a","cases":{"z":[]}}');
    });
    expect(imported).toBe(false);
    expect(localStorage.length).toBe(0);
    expect(result.current.progress).toEqual(create("rev-b"));
    expect(result.current.error).toBe("");
  });

  it("rejects a pending import and retained callbacks after switching away and back", async () => {
    const { result, rerender } = renderHook(({ revision }) => useReportProgress<Progress>(options(revision)), {
      initialProps: { revision: "rev-a" },
    });
    const stale = result.current;
    const confirm = vi.fn(() => true);
    const pending = stale.importFile(new File(['{"version":1,"revision":"rev-a","cases":{"old":[]}}'], "p.json"), {
      confirm,
    });
    rerender({ revision: "rev-b" });
    rerender({ revision: "rev-a" });
    act(() => {
      result.current.save((p) => ({ ...p, cases: { newer: [] } }));
      stale.save((p) => ({ ...p, cases: { stale: [] } }));
    });
    await act(async () => expect(await pending).toBe(false));
    expect(confirm).not.toHaveBeenCalled();
    expect(result.current.progress.cases).toEqual({ newer: [] });
    expect(JSON.parse(localStorage.getItem("test.progress.v1:rev-a")!).cases).toEqual({ newer: [] });
  });

  it("accepts saves from child layout effects on mount, update and revision switch", () => {
    function Child({ save, step }: { save: ReportProgress<Progress>["save"]; step: string }) {
      useLayoutEffect(() => {
        save((p) => ({ ...p, cases: { ...p.cases, [step]: [] } }));
      }, [save, step]);
      return null;
    }
    function Parent({ revision, step }: { revision: string; step: string }) {
      const { save } = useReportProgress<Progress>(options(revision));
      return <Child save={save} step={step} />;
    }
    const stored = (revision: string) => JSON.parse(localStorage.getItem(`test.progress.v1:${revision}`)!).cases;

    const { rerender } = render(<Parent revision="rev-a" step="mount" />);
    rerender(<Parent revision="rev-a" step="update" />);
    expect(stored("rev-a")).toEqual({ mount: [], update: [] });
    rerender(<Parent revision="rev-b" step="switch" />);
    expect(stored("rev-b")).toEqual({ switch: [] });
  });

  it("rejects saves after unmount", () => {
    const { result, unmount } = renderHook(() => useReportProgress<Progress>(options()));
    unmount();
    result.current.save((p) => ({ ...p, cases: { a: [] } }));
    expect(localStorage.length).toBe(0);
  });

  it("reset restores create() and persists it", () => {
    const { result } = renderHook(() => useReportProgress<Progress>(options()));
    act(() => result.current.save((p) => ({ ...p, cases: { a: [] } })));
    act(() => result.current.reset());
    expect(result.current.progress).toEqual(create("rev-a"));
    expect(JSON.parse(localStorage.getItem("test.progress.v1:rev-a")!).cases).toEqual({});
  });
});
