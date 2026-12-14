import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CacheTable } from "./CacheTable";

const empty = { entries: 0, bytes: 0, hits: 0, attempts: 0, hitRate: 0, meanMs: 0 };
const scope = {
  scope: "engineering",
  hitRate: 0.9,
  source: 1,
  misses: 0,
  queries: { l0: 2, index: 7, partial: 1, source: 0 },
  tiers: [
    { ...empty, tier: "L2", entries: 512, bytes: 1572864, hits: 1, attempts: 2, hitRate: 0.5, meanMs: 1.5, truncated: true },
    { ...empty, tier: "L0", disabled: true },
    { ...empty, tier: "L1", entries: 1200, bytes: 2048, hits: 8, attempts: 10, hitRate: 0.8, meanMs: 0.012 },
  ],
};
const resources = [
  {
    resource: "projects",
    scopes: [
      scope,
      {
        ...scope,
        scope: "sales",
        tiers: [
          { ...empty, tier: "L0" },
          { ...empty, tier: "L1", entries: 1, bytes: 250 },
        ],
        source: 0,
        hitRate: 0,
      },
    ],
  },
  { resource: "tasks", scopes: null },
  { resource: "comments", scopes: [] },
];

it("loads authorized cache contents only on expansion and pages through the records", async () => {
  const fetchRows = vi.fn()
    .mockResolvedValueOnce(Response.json([{ title: "first-record" }], { headers: { "Content-Range": "0-0/2" } }))
    .mockResolvedValueOnce(Response.json([{ title: "next-record" }], { headers: { "Content-Range": "1-1/2" } }))
    .mockResolvedValueOnce(new Response("Access denied", { status: 403 }))
    .mockResolvedValueOnce(Response.json([], { headers: { "Content-Range": "*/0" } }));
  vi.stubGlobal("fetch", fetchRows);
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CacheTable resources={resources} refreshing={false} refresh={vi.fn()} contentsBase={() => "/api/cache-data"} />
      </QueryClientProvider>,
    );
    expect(fetchRows).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("engineering"));
    expect(await screen.findByText(/first-record/)).toBeTruthy();
    expect(fetchRows.mock.calls[0]?.[0]).toBe("/api/cache-data/projects?limit=20&offset=0");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText(/next-record/)).toBeTruthy();
    expect(fetchRows.mock.calls[1]?.[0]).toBe("/api/cache-data/projects?limit=20&offset=1");
    expect(screen.queryByText(/first-record/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Access denied");
    expect(screen.queryByText(/next-record/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(await screen.findByText("No records on this page.")).toBeTruthy();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("explains when only cache statistics are available", () => {
  render(<CacheTable resources={resources} refreshing={false} refresh={vi.fn()} contentsBase={() => undefined} />);
  fireEvent.click(screen.getByText("engineering"));
  expect(screen.getByText("Only statistics are available for this cache.")).toBeTruthy();
});

it("compares tiers by name on one row per scope and preserves exact counts on expansion", () => {
  render(<CacheTable resources={resources} refreshing={false} refresh={vi.fn()} />);
  const table = screen.getByRole("table");
  for (const tier of ["L0", "L1", "L2"]) expect(within(table).getByRole("columnheader", { name: new RegExp("^" + tier) })).toBeTruthy();
  const row = within(table).getByText("engineering").closest("tr")!;
  const cells = within(row).getAllByRole("cell");
  expect(cells[1]?.textContent).toContain("Off");
  expect(cells[2]?.textContent).toContain("1.2K");
  expect(cells[2]?.textContent).toContain("2 KB");
  expect(cells[2]?.textContent).toContain("12 µs");
  expect(cells[3]?.textContent).toContain("≥ 1.5 MB");
  const bar = within(row).getByRole("progressbar", { name: "L2 hit rate" });
  expect(bar.getAttribute("aria-valuenow")).toBe("1");
  expect(bar.getAttribute("aria-valuemax")).toBe("2");
  expect(within(row).getByText("90%")).toBeTruthy();
  fireEvent.click(row);
  expect(screen.getByText("1,200")).toBeTruthy();
  expect(screen.getByText("≥ 1,572,864 B")).toBeTruthy();
});

it("distinguishes idle tiers, absent metrics and empty scopes and retains refresh when filtering", () => {
  const refresh = vi.fn();
  render(<CacheTable resources={resources} refreshing={false} refresh={refresh} />);
  expect(screen.getByText("1 entry")).toBeTruthy();
  expect(screen.queryByText("No gets")).toBeNull();
  expect(screen.getByText("Empty")).toBeTruthy();
  expect(screen.getByText("Tier metrics unavailable")).toBeTruthy();
  expect(screen.getByText("No active scopes")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Registry"), { target: { value: "tasks" } });
  expect(screen.queryByText("engineering")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(refresh).toHaveBeenCalledOnce();
});

it("omits zero size and entry counts while keeping tier activity", () => {
  const tiers = [
    { ...empty, tier: "L0", attempts: 3 },
    { ...empty, tier: "L1", entries: 1 },
    { ...empty, tier: "L2", bytes: 2048 },
  ];
  render(<CacheTable resources={[{ resource: "prs", scopes: [{ ...scope, tiers }] }]} refreshing={false} refresh={vi.fn()} />);
  expect(screen.queryByText("0 entries")).toBeNull();
  expect(screen.queryByText("0 B")).toBeNull();
  expect(screen.queryByText("0%")).toBeNull();
  expect(screen.getByText("3 misses")).toBeTruthy();
  expect(screen.getByText("1 entry")).toBeTruthy();
  expect(screen.getByText("2 KB")).toBeTruthy();
  expect(screen.getByRole("progressbar", { name: "L0 hit rate" }).getAttribute("aria-valuemax")).toBe("3");
});

it("omits an implicit scope from the cache cell", () => {
  const id = "00000000-0000-0000-0000-000000000001";
  render(<CacheTable resources={[{ resource: "prs", scopes: [{ ...scope, scope: id }] }]} refreshing={false} refresh={vi.fn()} />);
  expect(screen.getByRole("cell", { name: "prs" }).textContent).toBe("prs");
  expect(screen.queryByTitle(id)).toBeNull();
  expect(screen.getByRole("progressbar", { name: "Query breakdown" }).getAttribute("aria-valuemax")).toBe("10");
});

it("keeps long scopes distinguishable when a cache has multiple scopes", () => {
  const id = "00000000-0000-0000-0000-000000000001";
  render(<CacheTable resources={[{ resource: "prs", scopes: [scope, { ...scope, scope: id }] }]} refreshing={false} refresh={vi.fn()} />);
  expect(screen.getByTitle(id).textContent).toEqual("00000000…00000001");
});
