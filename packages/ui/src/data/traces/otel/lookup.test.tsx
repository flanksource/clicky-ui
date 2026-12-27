import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { SearchValues } from "./api";
import { readBrowserLocation } from "./browser-state";
import { searchParams } from "./api";
import { lookupParams, useTraceLookup } from "./lookup";

afterEach(() => vi.unstubAllGlobals());

const answer = (count: number, refreshAfterMs: number) => new Response(JSON.stringify({
  filters: { services: { options: { api: { plain: "api" }, web: { plain: "web" } }, counts: { web: count, api: 1 } } }, refreshAfterMs,
}));

function setup(values: SearchValues, ...answers: Response[]) {
  const fetched = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
  answers.forEach((response) => fetched.mockResolvedValueOnce(response));
  vi.stubGlobal("fetch", fetched);
  const client = new QueryClient();
  const hook = renderHook((search: SearchValues) => useTraceLookup("/traces", search), {
    initialProps: values, wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  return { ...hook, fetched };
}

it("asks for a filter's values only when it is opened, and again only once they are stale", async () => {
  const { result, rerender, fetched } = setup({ lookback: "30m" }, answer(3, 60_000));
  rerender({ lookback: "15m" });
  expect(fetched).not.toHaveBeenCalled();
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0).options).toEqual([{ value: "web", label: "web", count: 3 }, { value: "api", label: "api", count: 1 }]));
  act(() => result.current.open("services", 0));
  expect(fetched).toHaveBeenCalledTimes(1);
  expect(fetched.mock.calls[0]![0]).toBe("/traces?lookback=15m&__lookup=filters&__lookup_filter=services");
});

it("catches up with a reload the server has already started", async () => {
  const { result, fetched } = setup({}, answer(3, 20), answer(9, 60_000));
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0).options[0]).toMatchObject({ value: "web", count: 9 }));
  expect(fetched).toHaveBeenCalledTimes(2);
});

it("reports why the values could not be found", async () => {
  const { result } = setup({}, new Response("the index is gone", { status: 400 }));
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0)).toMatchObject({ loading: false, error: "the index is gone" }));
});

it("says so when the server answers with a search instead of values", async () => {
  const { result } = setup({}, new Response(JSON.stringify({ traces: [], total: 0 })));
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0).error).toMatch(/does not offer filter values/));
});

it("stops asking after a reload fails, keeping the values it had", async () => {
  const { result, fetched } = setup({}, answer(3, 20), new Response("busy", { status: 503 }));
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0).error).toBe("busy"));
  await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
  expect(fetched).toHaveBeenCalledTimes(2);
  expect(result.current.offer("services", 0).options).toHaveLength(2);
});

it("finds the values of an attribute the search does not filter by yet", async () => {
  const { result, fetched } = setup({}, new Response(JSON.stringify({ filters: { "attribute:db.name": { options: { "db.name=orders": { plain: "orders" } }, counts: {} } }, refreshAfterMs: 60_000 })));
  act(() => result.current.open("attribute:db.name", 0));
  await waitFor(() => expect(result.current.offer("attribute:db.name", 0).options).toEqual([{ value: "db.name=orders", label: "orders" }]));
  expect(fetched).toHaveBeenCalledOnce();
});

it("stops asking for a filter the search no longer has", async () => {
  const { result, rerender, fetched } = setup({ and: [{}] }, answer(3, 100), answer(4, 100));
  act(() => result.current.open("services", 1));
  await waitFor(() => expect(result.current.offer("services", 1).options).toHaveLength(2));
  rerender({ and: [] });
  await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
  expect(fetched).toHaveBeenCalledTimes(1);
  expect(result.current.offer("services", 1).options).toEqual([]);
});

it("asks within the filter's own group, less its own selection and the page", () => {
  const values: SearchValues = { services: { web: "include" }, attributes: { "a=1": "include", b: "include" }, and: [{ services: { db: "include" }, statuses: { error: "include" } }], offset: 100, limit: 50 };
  expect(new URLSearchParams(lookupParams(values, "attribute:a", 0)).get("attributes")).toBe('{"b":"include"}');
  expect(new URLSearchParams(lookupParams(values, "attribute:a", 0)).has("and")).toBe(false);
  const further = new URLSearchParams(lookupParams(values, "services", 1, "d"));
  expect(Object.fromEntries(further)).toEqual({ services: '{"web":"include"}', attributes: '{"a=1":"include","b":"include"}', and: '[{"statuses":{"error":"include"}}]', __lookup: "filters", __lookup_filter: "services", __group: "1", __lookup_q: "d" });
});

it("keeps what the page pins when it leaves out the filter's own selection", () => {
  const pinned: SearchValues = { services: { api: "include" }, attributes: { "a=1": "include" } };
  const values: SearchValues = { services: { api: "include", web: "include" }, attributes: { "a=1": "include", "a=2": "include" } };
  expect(new URLSearchParams(lookupParams(values, "services", 0, "", pinned)).get("services")).toBe('{"api":"include"}');
  expect(new URLSearchParams(lookupParams(values, "attribute:a", 0, "", pinned)).get("attributes")).toBe('{"a=1":"include"}');
});

it("offers nothing found at another endpoint or source until it is opened there", async () => {
  const fetched = vi.fn((_url: string) => Promise.resolve(answer(3, 60_000)));
  vi.stubGlobal("fetch", fetched);
  const client = new QueryClient();
  const { result, rerender } = renderHook(({ url, source }) => useTraceLookup(url, { source }), {
    initialProps: { url: "/a", source: "one" }, wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0).options).toHaveLength(2));
  for (const next of [{ url: "/a", source: "two" }, { url: "/b", source: "one" }]) {
    const { scope } = result.current;
    rerender(next);
    expect(result.current.scope).not.toBe(scope);
    expect(result.current.offer("services", 0).options).toEqual([]);
  }
  expect(fetched).toHaveBeenCalledTimes(1);
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0).options).toHaveLength(2));
  expect(fetched.mock.calls[1]![0]).toMatch(/^\/b\?/);
});

it("asks again for the opened filters when the page pins something else", async () => {
  const fetched = vi.fn((url: string) => Promise.resolve(answer(url.includes("beta") ? 9 : 3, 60_000)));
  vi.stubGlobal("fetch", fetched);
  const client = new QueryClient();
  const pin = (name: string): SearchValues => ({ operations: { [name]: "include" } });
  const { result, rerender } = renderHook(({ pinned }) => useTraceLookup("/traces", pinned, pinned), {
    initialProps: { pinned: pin("alpha") }, wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  act(() => result.current.open("services", 0));
  await waitFor(() => expect(result.current.offer("services", 0).options[0]).toMatchObject({ count: 3 }));
  const { scope } = result.current;
  rerender({ pinned: pin("alpha") });
  expect(result.current.scope).toBe(scope);
  expect(fetched).toHaveBeenCalledTimes(1);

  rerender({ pinned: pin("beta") });
  expect(result.current.scope).not.toBe(scope);
  expect(result.current.offer("services", 0)).toMatchObject({ options: [], loading: true });
  await waitFor(() => expect(result.current.offer("services", 0).options[0]).toMatchObject({ count: 9 }));
  expect(fetched).toHaveBeenCalledTimes(2);
});

it("keeps further spans in the URL, and refuses ones it does not know", () => {
  const values: SearchValues = { and: [{ statuses: { error: "include" }, minDuration: "1s" }] };
  expect(readBrowserLocation(`?${searchParams(values)}`).values).toEqual(values);
  expect(() => readBrowserLocation(`?and=${encodeURIComponent('[{"service":"x"}]')}`)).toThrow(/unknown span filter/);
  expect(() => readBrowserLocation(`?and=${encodeURIComponent('[{"minDuration":"bad"}]')}`)).toThrow(/minDuration must be a number/);
  expect(() => readBrowserLocation("?maxDuration=bad")).toThrow(/maxDuration must be a number/);
});
