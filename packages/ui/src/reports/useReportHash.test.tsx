import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { formatReportHash, parseReportHash, useReportHash } from "./useReportHash";

describe("parseReportHash / formatReportHash", () => {
  it("parses with or without the leading #", () => {
    expect(parseReportHash("#view=tests&case=a%20b").get("case")).toBe("a b");
    expect(parseReportHash("view=tests").get("view")).toBe("tests");
    expect([...parseReportHash("").keys()]).toEqual([]);
  });

  it("formats records, dropping undefined values", () => {
    expect(formatReportHash({ view: "tests", case: "a b", none: undefined })).toBe("view=tests&case=a+b");
    expect(formatReportHash(new URLSearchParams({ x: "1" }))).toBe("x=1");
    expect(formatReportHash("raw=1")).toBe("raw=1");
    expect(formatReportHash("#raw=1")).toBe("raw=1");
  });
});

describe("useReportHash", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/#view=specs");
  });
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("reads the current hash", () => {
    const { result } = renderHook(() => useReportHash());
    expect(result.current.get("view")).toBe("specs");
    expect(result.current.has("case")).toBe(false);
    expect(result.current.hash).toBe("#view=specs");
  });

  it("follows hashchange events", async () => {
    const { result } = renderHook(() => useReportHash());
    act(() => {
      window.location.hash = "view=tests&case=1";
    });
    await waitFor(() => expect(result.current.get("view")).toBe("tests"));
    expect(result.current.get("case")).toBe("1");
  });

  it("navigate pushes a hash and re-renders", async () => {
    const { result } = renderHook(() => useReportHash());
    const before = window.history.length;
    act(() => result.current.navigate({ view: "tests" }));
    expect(window.location.hash).toBe("#view=tests");
    await waitFor(() => expect(result.current.get("view")).toBe("tests"));
    expect(window.history.length).toBe(before + 1);
  });

  it("navigate with replace does not add a history entry but still re-renders", () => {
    const { result } = renderHook(() => useReportHash());
    const before = window.history.length;
    act(() => result.current.navigate({ view: "tests" }, { replace: true }));
    expect(window.location.hash).toBe("#view=tests");
    expect(result.current.get("view")).toBe("tests");
    expect(window.history.length).toBe(before);
  });
});
