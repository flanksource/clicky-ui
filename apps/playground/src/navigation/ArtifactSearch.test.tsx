import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ArtifactSearch } from "./ArtifactSearch";
import { fetchNavigation } from "./api";
import type { NavigationQuery, NavigationResponse } from "./types";

vi.mock("./api", () => ({ fetchNavigation: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

type Pending = { query: NavigationQuery; signal: AbortSignal; resolve: (response: NavigationResponse) => void; reject: (error: Error) => void };

function held() {
  const pending: Pending[] = [];
  vi.mocked(fetchNavigation).mockImplementation(
    (query, signal) => new Promise((resolve, reject) => pending.push({ query, signal: signal!, resolve, reject })),
  );
  return pending;
}

const response = (slug: string): NavigationResponse => ({
  children: [
    {
      key: slug,
      kind: "page",
      label: slug,
      slug,
      source: "pages",
      hasChildren: false,
      activity: { updated: 0, commented: 0, resolved: 0, openCount: 0, resolvedCount: 0 },
    },
  ],
});

function search(value: string) {
  fireEvent.change(screen.getByRole("combobox", { name: "Search artifacts" }), { target: { value } });
}

function open(onNavigate = vi.fn()) {
  render(<ArtifactSearch onNavigate={onNavigate} />);
  act(() => window.dispatchEvent(new Event("playground-search")));
  return onNavigate;
}

it("searches pages and documents at once and shows each group as it arrives", async () => {
  const pending = held();
  const onNavigate = open();
  search("welcome");
  await waitFor(() => expect(pending).toHaveLength(2));
  expect(pending.map((call) => call.query)).toEqual([
    { node: "", sort: "none", filters: [], age: "all", q: "welcome", scope: "pages" },
    { node: "", sort: "none", filters: [], age: "all", q: "welcome", scope: "documents" },
  ]);

  await act(async () => pending[0]!.resolve(response("welcome")));
  expect(screen.getByRole("group", { name: "Pages" })).toBeTruthy();
  expect(screen.queryByRole("group", { name: "Documents" })).toBeNull();
  expect(screen.getByRole("progressbar", { name: "Searching" })).toBeTruthy();

  await act(async () => pending[1]!.resolve(response("welcome-notes")));
  expect(screen.getByRole("group", { name: "Documents" })).toBeTruthy();
  expect(screen.queryByRole("progressbar", { name: "Searching" })).toBeNull();
  fireEvent.click(screen.getByRole("option", { name: /welcome-notes/ }));
  expect(onNavigate).toHaveBeenCalledWith("welcome-notes");
});

it("aborts and ignores the search it replaces", async () => {
  const pending = held();
  open();
  search("old");
  await waitFor(() => expect(pending).toHaveLength(2));
  search("welcome");
  await waitFor(() => expect(pending).toHaveLength(4));
  expect(pending.map((call) => call.signal.aborted)).toEqual([true, true, false, false]);

  await act(async () => {
    pending[2]!.resolve(response("welcome"));
    pending[0]!.resolve(response("old"));
  });
  expect(screen.queryByRole("option", { name: /old/ })).toBeNull();
  expect(screen.getByRole("option", { name: /welcome/ })).toBeTruthy();
});

it("shows one group's failure without hiding the other", async () => {
  const pending = held();
  open();
  search("welcome");
  await waitFor(() => expect(pending).toHaveLength(2));
  await act(async () => {
    pending[0]!.resolve(response("welcome"));
    pending[1]!.reject(new Error("Gavel is unreachable"));
  });
  expect(screen.getByRole("option", { name: /welcome/ })).toBeTruthy();
  expect(screen.getByText("Document search failed")).toBeTruthy();
  expect(screen.getByText("Gavel is unreachable")).toBeTruthy();
});
