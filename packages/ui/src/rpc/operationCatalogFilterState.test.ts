import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useOperationCatalogFilterState } from "./operationCatalogFilterState";
import type { OpenAPIParameter } from "./types";

const listParameters: OpenAPIParameter[] = [
  { name: "q", in: "query" },
  { name: "stream", in: "query" },
];

function renderState(
  overrides: Partial<
    Parameters<typeof useOperationCatalogFilterState>[0]
  > = {},
) {
  return renderHook(() =>
    useOperationCatalogFilterState({
      listParameters,
      lockedValues: {},
      urlState: undefined,
      ...overrides,
    }),
  );
}

describe("useOperationCatalogFilterState", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("keeps bulk selection across paging and sorting but clears it permanently on search", () => {
    const { result } = renderState({
      listParameters: [
        ...listParameters,
        { name: "offset", in: "query", "x-clicky": { role: "offset" } },
        { name: "sort", in: "query", "x-clicky": { role: "sort" } },
      ],
    });
    const selection = { ids: ["widget-1"], rows: [], scopeId: "all-matching" };
    act(() => result.current.setSelection(selection));
    act(() => result.current.setFilters({ offset: "10", sort: "name" }));
    expect(result.current.selection).toEqual(selection);

    act(() =>
      result.current.setFilters((filters) => ({ ...filters, q: "new" }))
    );
    expect(result.current.selection).toBeUndefined();
    act(() => result.current.setFilters({}));
    expect(result.current.selection).toBeUndefined();
  });

  it.each(["stream", "tenant"])("clears bulk selection permanently when the locked %s changes", (name) => {
    const { result, rerender } = renderHook(
      (value: string) =>
        useOperationCatalogFilterState({
          listParameters,
          lockedValues: { [name]: value },
          urlState: undefined,
        }),
      { initialProps: "one" },
    );
    const selection = { ids: ["widget-1"], rows: [], scopeId: "all-matching" };
    act(() => result.current.setSelection(selection));
    rerender("one");
    expect(result.current.selection).toEqual(selection);

    rerender("two");
    expect(result.current.selection).toBeUndefined();
    rerender("one");
    expect(result.current.selection).toBeUndefined();
  });

  it("merges lockedValues into effectiveFilters without adding them to filters itself", () => {
    const { result } = renderState({ lockedValues: { stream: "trace-1" } });

    expect(result.current.filters).toEqual({});
    expect(result.current.effectiveFilters).toEqual({ stream: "trace-1" });
  });

  it("lets a locked value be overridden in effectiveFilters after a filter edit, still winning", () => {
    const { result } = renderState({ lockedValues: { stream: "trace-1" } });

    act(() => {
      result.current.setFilters((current) => ({ ...current, q: "foo" }));
    });

    expect(result.current.filters).toEqual({ q: "foo" });
    expect(result.current.effectiveFilters).toEqual({
      q: "foo",
      stream: "trace-1",
    });
  });

  it("seeds filters from the URL by default", () => {
    window.history.replaceState(null, "", "/?q=preset");
    const { result } = renderState();

    expect(result.current.filters).toEqual({ q: "preset" });
  });

  it("seeds nothing from the URL when urlState is false", () => {
    window.history.replaceState(null, "", "/?q=preset");
    const { result } = renderState({ urlState: false });

    expect(result.current.filters).toEqual({});
  });

  it("writes filter edits to the URL by default", () => {
    const { result } = renderState();

    act(() => {
      result.current.setFilters({ q: "foo" });
    });

    expect(new URLSearchParams(window.location.search).get("q")).toBe("foo");
  });

  it("writes nothing to the URL when urlState is false", () => {
    const { result } = renderState({ urlState: false });

    act(() => {
      result.current.setFilters({ q: "foo" });
    });

    expect(window.location.search).toBe("");
  });

  it("namespaces written filters under the given prefix", () => {
    const { result } = renderState({ urlState: { prefix: "tr" } });

    act(() => {
      result.current.setFilters({ q: "foo" });
    });

    const params = new URLSearchParams(window.location.search);
    expect(params.get("tr.q")).toBe("foo");
    expect(params.has("q")).toBe(false);
  });

  it("never writes a locked param's key to the URL", () => {
    const { result } = renderState({ lockedValues: { stream: "trace-1" } });

    act(() => {
      result.current.setFilters({ q: "foo", stream: "trace-1" });
    });

    expect(new URLSearchParams(window.location.search).has("stream")).toBe(
      false,
    );
  });

  it("seeds a filter from initialValues when the URL has no value for it", () => {
    const { result } = renderState({ initialValues: { q: "seeded" } });

    expect(result.current.filters).toEqual({ q: "seeded" });
  });

  it("lets the URL value win over initialValues for the same key", () => {
    window.history.replaceState(null, "", "/?q=preset");
    const { result } = renderState({ initialValues: { q: "seeded" } });

    expect(result.current.filters).toEqual({ q: "preset" });
  });

  it("still applies initialValues when urlState is false", () => {
    const { result } = renderState({
      urlState: false,
      initialValues: { q: "seeded" },
    });

    expect(result.current.filters).toEqual({ q: "seeded" });
  });

  it("keeps an initialValues seed editable, unlike a locked value", () => {
    const { result } = renderState({ initialValues: { q: "seeded" } });

    act(() => {
      result.current.setFilters((current) => ({ ...current, q: "edited" }));
    });

    expect(result.current.filters).toEqual({ q: "edited" });
    expect(new URLSearchParams(window.location.search).get("q")).toBe(
      "edited",
    );
  });
});
