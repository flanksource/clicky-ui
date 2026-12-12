import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { RouterProvider } from "../rpc/RouterProvider";
import { useMemoryRouter, type RouterAdapter } from "../rpc/router";
import { useUrlState, useUrlTableState } from "./use-url-state";

function memoryWrapper(initial: string, spy?: { current: RouterAdapter | null }) {
  return function Wrapper({ children }: { children: ReactNode }) {
    const adapter = useMemoryRouter(initial);
    if (spy) spy.current = adapter;
    return <RouterProvider adapter={adapter}>{children}</RouterProvider>;
  };
}

describe("useUrlState", () => {
  it("returns the default when the key is absent and the raw string when present", () => {
    const absent = renderHook(() => useUrlState("tab", { defaultValue: "overview" }), {
      wrapper: memoryWrapper("/p"),
    });
    expect(absent.result.current[0]).toBe("overview");
    const present = renderHook(() => useUrlState("tab", { defaultValue: "overview" }), {
      wrapper: memoryWrapper("/p?tab=checks"),
    });
    expect(present.result.current[0]).toBe("checks");
  });

  it("writes the value, drops it again when set back to the default, and keeps other params and the hash", () => {
    const spy = { current: null as RouterAdapter | null };
    const { result } = renderHook(() => useUrlState("tab", { defaultValue: "overview" }), {
      wrapper: memoryWrapper("/p?x=1#frag", spy),
    });
    act(() => result.current[1]("checks"));
    expect(result.current[0]).toBe("checks");
    expect(spy.current).toMatchObject({ pathname: "/p", search: "?x=1&tab=checks", hash: "#frag" });
    act(() => result.current[1]("overview"));
    expect(spy.current).toMatchObject({ pathname: "/p", search: "?x=1", hash: "#frag" });
  });

  it("round-trips typed values through parse and serialize", () => {
    const { result } = renderHook(
      () =>
        useUrlState<number>("n", {
          defaultValue: 1,
          parse: (raw) => Number.parseInt(raw, 10),
          serialize: String,
        }),
      { wrapper: memoryWrapper("/p?n=7") },
    );
    expect(result.current[0]).toBe(7);
    act(() => result.current[1](9));
    expect(result.current[0]).toBe(9);
  });

  it("uses history replace when asked and push otherwise", () => {
    const navigate = vi.fn();
    const adapter: RouterAdapter = {
      pathname: "/p",
      search: "",
      hash: "",
      navigate,
      renderLink: ({ to, children }) => <a href={to}>{children}</a>,
    };
    const wrapper = ({ children }: { children: ReactNode }) => (
      <RouterProvider adapter={adapter}>{children}</RouterProvider>
    );
    const { result } = renderHook(() => useUrlState("q", { defaultValue: "" }), { wrapper });
    act(() => result.current[1]("a"));
    act(() => result.current[1]("ab", { replace: true }));
    expect(navigate.mock.calls).toEqual([
      ["/p?q=a", { replace: false }],
      ["/p?q=ab", { replace: true }],
    ]);
  });

  it("composes two writes issued in the same tick instead of dropping the first", () => {
    const spy = { current: null as RouterAdapter | null };
    const { result } = renderHook(
      () => ({
        tab: useUrlState("tab", { defaultValue: "a" }),
        sel: useUrlState("sel", { defaultValue: "" }),
      }),
      { wrapper: memoryWrapper("/p", spy) },
    );
    act(() => {
      result.current.tab[1]("b");
      result.current.sel[1]("row-3");
    });
    expect(spy.current?.search).toBe("?tab=b&sel=row-3");
  });

  it("throws when the adapter does not expose a search string", () => {
    const adapter: RouterAdapter = {
      pathname: "/p",
      navigate: () => {},
      renderLink: ({ to, children }) => <a href={to}>{children}</a>,
    };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      renderHook(() => useUrlState("tab", { defaultValue: "a" }), {
        wrapper: ({ children }) => <RouterProvider adapter={adapter}>{children}</RouterProvider>,
      }),
    ).toThrow(/RouterAdapter.search/);
  });

  it("surfaces a parse failure with the key and raw value instead of falling back", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      renderHook(
        () =>
          useUrlState<number>("n", {
            defaultValue: 1,
            parse: (raw) => {
              const value = Number.parseInt(raw, 10);
              if (Number.isNaN(value)) throw new Error("not a number");
              return value;
            },
            serialize: String,
          }),
        { wrapper: memoryWrapper("/p?n=abc") },
      ),
    ).toThrow(/useUrlState\("n"\).*"abc".*not a number/);
  });
});

describe("useUrlTableState", () => {
  it("reads search, sort, 1-based URL page as a 0-based page, page size and filters", () => {
    const { result } = renderHook(() => useUrlTableState(), {
      wrapper: memoryWrapper("/t?q=inv&sort=-amount&page=3&size=50&f.status=open&f.status=late&f.owner=ann"),
    });
    expect(result.current.state).toEqual({
      search: "inv",
      sort: { key: "amount", dir: "desc" },
      page: 2,
      pageSize: 50,
      filters: { status: ["open", "late"], owner: ["ann"] },
    });
  });

  it("defaults to an empty state and the configured page size", () => {
    const { result } = renderHook(() => useUrlTableState({ defaultPageSize: 25 }), {
      wrapper: memoryWrapper("/t"),
    });
    expect(result.current.state).toEqual({ search: "", sort: null, page: 0, pageSize: 25, filters: {} });
  });

  it("namespaces every key with the prefix and ignores unprefixed ones", () => {
    const spy = { current: null as RouterAdapter | null };
    const { result } = renderHook(() => useUrlTableState({ prefix: "runs" }), {
      wrapper: memoryWrapper("/t?q=other&runs.q=mine", spy),
    });
    expect(result.current.state.search).toBe("mine");
    act(() => result.current.setSort({ key: "name", dir: "asc" }));
    expect(spy.current?.search).toBe("?q=other&runs.q=mine&runs.sort=name");
  });

  it("replaces history while typing a search and resets the page", () => {
    const navigate = vi.fn();
    const adapter: RouterAdapter = {
      pathname: "/t",
      search: "?page=4",
      hash: "",
      navigate,
      renderLink: ({ to, children }) => <a href={to}>{children}</a>,
    };
    const { result } = renderHook(() => useUrlTableState(), {
      wrapper: ({ children }) => <RouterProvider adapter={adapter}>{children}</RouterProvider>,
    });
    act(() => result.current.setSearch("abc"));
    expect(navigate).toHaveBeenCalledWith("/t?q=abc", { replace: true });
  });

  it("pushes history for sort, filter and page changes, and filter or size changes reset the page", () => {
    const spy = { current: null as RouterAdapter | null };
    const { result } = renderHook(() => useUrlTableState(), {
      wrapper: memoryWrapper("/t?page=4", spy),
    });
    act(() => result.current.setPage(1));
    expect(spy.current?.search).toBe("?page=2");
    act(() => result.current.setFilter("status", ["open", "late"]));
    expect(spy.current?.search).toBe("?f.status=open&f.status=late");
    act(() => result.current.setPageSize(100));
    expect(spy.current?.search).toBe("?f.status=open&f.status=late&size=100");
    act(() => result.current.setFilter("status", []));
    expect(spy.current?.search).toBe("?size=100");
  });

  it("serialises sort descending with a leading minus and clears it with null", () => {
    const spy = { current: null as RouterAdapter | null };
    const { result } = renderHook(() => useUrlTableState(), {
      wrapper: memoryWrapper("/t", spy),
    });
    act(() => result.current.setSort({ key: "amount", dir: "desc" }));
    expect(spy.current?.search).toBe("?sort=-amount");
    act(() => result.current.setSort(null));
    expect(spy.current?.search ?? "").toBe("");
  });

  it("applies several changes as one navigation through update()", () => {
    const navigate = vi.fn();
    const adapter: RouterAdapter = {
      pathname: "/t",
      search: "",
      hash: "",
      navigate,
      renderLink: ({ to, children }) => <a href={to}>{children}</a>,
    };
    const { result } = renderHook(() => useUrlTableState(), {
      wrapper: ({ children }) => <RouterProvider adapter={adapter}>{children}</RouterProvider>,
    });
    act(() => result.current.update({ search: "x", sort: { key: "a", dir: "asc" }, filters: { s: ["1"] } }));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/t?q=x&sort=a&f.s=1", { replace: false });
  });

  it("rejects a non-positive page in the URL loudly", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      renderHook(() => useUrlTableState(), { wrapper: memoryWrapper("/t?page=0") }),
    ).toThrow(/page/);
  });

  it("drives a rendered table toolbar end to end", () => {
    function Toolbar() {
      const { state, setSearch } = useUrlTableState();
      return (
        <div>
          <input aria-label="search" value={state.search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      );
    }
    function Host() {
      const adapter = useMemoryRouter("/t");
      return (
        <RouterProvider adapter={adapter}>
          <Toolbar />
          <span data-testid="search">{adapter.search}</span>
        </RouterProvider>
      );
    }
    render(<Host />);
    fireEvent.change(screen.getByLabelText("search"), { target: { value: "abc" } });
    expect(screen.getByTestId("search").textContent).toBe("?q=abc");
  });
});
