import { expect, it, vi } from "vitest";
import type { PageEntry } from "../registry";
import { entryMenus, type NavigationMenuDeps } from "./menus";
import type { NavigationEntry } from "./types";

const entry: NavigationEntry = {
  key: "page-item:notes",
  label: "notes",
  kind: "page",
  source: "pages",
  slug: "notes",
  hasChildren: false,
  activity: { updated: 0, commented: 0, resolved: 0, openCount: 0, resolvedCount: 0 },
};
const deps = (kind: PageEntry["kind"]): NavigationMenuDeps => ({
  actionsDisabled: false,
  disabledReason: undefined,
  setPageAction: vi.fn(),
  pageFor: () => ({ kind, slug: "notes" }) as PageEntry,
  repository: { refresh: vi.fn(), review: vi.fn(), openMarkdown: vi.fn(), editRules: vi.fn() },
});
const actions = (kind: PageEntry["kind"]) =>
  entryMenus(entry, deps(kind)).item!.items.map(({ label, disabled, title }) => ({ label, disabled, ...(title ? { title } : {}) }));

it("offers to move and rename a component page", () => {
  expect(actions("component")).toEqual(["Rename", "Move", "Delete"].map((label) => ({ label, disabled: false })));
});

it("says why a markdown page cannot be moved or renamed, and still deletes it", () => {
  const blocked = { disabled: true, title: "Markdown pages cannot be moved or renamed here yet; rename the file on disk" };
  expect(actions("markdown")).toEqual([{ label: "Rename", ...blocked }, { label: "Move", ...blocked }, { label: "Delete", disabled: false }]);
});
