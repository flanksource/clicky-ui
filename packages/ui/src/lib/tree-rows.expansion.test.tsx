import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useTreeExpansion } from "./tree-rows";

describe("useTreeExpansion", () => {
  it("keeps its own overrides until the host takes control", () => {
    const { result } = renderHook(() => useTreeExpansion({}));
    expect(result.current.state).toEqual({});
    act(() => result.current.set("a", true));
    expect(result.current.state).toEqual({ a: true });
    act(() => result.current.set("b", false));
    expect(result.current.state).toEqual({ a: true, b: false });
  });

  it("reports every change and never keeps a copy when controlled", () => {
    const onExpandedChange = vi.fn();
    const { result, rerender } = renderHook(({ expanded }) => useTreeExpansion({ expanded, onExpandedChange }), {
      initialProps: { expanded: { a: true } as Record<string, boolean> },
    });
    act(() => result.current.set("b", true));
    expect(onExpandedChange).toHaveBeenCalledExactlyOnceWith({ a: true, b: true });
    // The host ignored the change, so nothing opened.
    expect(result.current.state).toEqual({ a: true });
    rerender({ expanded: { a: true, b: true } });
    expect(result.current.state).toEqual({ a: true, b: true });
  });

  it("refuses controlled expansion without onExpandedChange", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useTreeExpansion({ expanded: {} }))).toThrow("requires onExpandedChange");
    consoleError.mockRestore();
  });

  it("resolves a node against its override, then the default", () => {
    const { result } = renderHook(() => useTreeExpansion<string>({ defaultExpanded: (node, depth) => node === "deep" && depth === 2 }));
    expect(result.current.isOpen("deep", "k1", 2)).toBe(true);
    expect(result.current.isOpen("deep", "k1", 1)).toBe(false);
    act(() => result.current.set("k1", false));
    expect(result.current.isOpen("deep", "k1", 2)).toBe(false);
  });
});
