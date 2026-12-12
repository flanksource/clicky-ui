import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { expect, userEvent, within } from "storybook/test";
import { RouterProvider } from "../rpc/RouterProvider";
import { useMemoryRouter } from "../rpc/router";
import { useUnsavedChangesGuard } from "./use-unsaved-changes-guard";
import { useUrlState, useUrlTableState } from "./use-url-state";

const meta: Meta = {
  title: "Hooks/URL state",
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "`useUrlState` and `useUrlTableState` keep list state in the query string through the RouterAdapter, so it survives reloads and can be shared. `useUnsavedChangesGuard` adds the browser's leave-page prompt while a form is dirty.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

function TableStateDemo() {
  const { state, setSearch, setSort, setPage, setFilter } = useUrlTableState({ prefix: "runs" });
  return (
    <div className="flex flex-col gap-density-2 text-sm">
      <input
        aria-label="Search runs"
        className="rounded-md border border-input bg-background px-2 py-1"
        value={state.search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="flex gap-density-2">
        <button type="button" onClick={() => setSort({ key: "started", dir: "desc" })}>
          Sort by started (newest)
        </button>
        <button type="button" onClick={() => setFilter("status", ["failed", "timeout"])}>
          Filter failed
        </button>
        <button type="button" onClick={() => setPage(state.page + 1)}>
          Next page
        </button>
      </div>
      <pre className="text-xs">{JSON.stringify(state)}</pre>
    </div>
  );
}

function TabState() {
  const [tab, setTab] = useUrlState("tab", { defaultValue: "overview" });
  return (
    <div className="mt-density-3 text-sm">
      Tab: {tab}{" "}
      <button type="button" onClick={() => setTab("history")}>
        Go to history
      </button>
    </div>
  );
}

function Host({ children }: { children: ReactNode }) {
  const router = useMemoryRouter("/runs");
  return (
    <RouterProvider adapter={router}>
      {children}
      <p className="mt-density-3 font-mono text-xs text-muted-foreground" data-testid="url">
        {router.pathname}
        {router.search}
      </p>
    </RouterProvider>
  );
}

export const TableState: Story = {
  render: () => (
    <Host>
      <TableStateDemo />
      <TabState />
    </Host>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText("Search runs"), "oom");
    await userEvent.click(canvas.getByRole("button", { name: "Filter failed" }));
    await userEvent.click(canvas.getByRole("button", { name: "Go to history" }));
    await expect(canvas.getByTestId("url")).toHaveTextContent(
      "/runs?runs.q=oom&runs.f.status=failed&runs.f.status=timeout&tab=history",
    );
  },
};

function GuardedForm() {
  const [draft, setDraft] = useState("");
  const { confirmNavigation } = useUnsavedChangesGuard(draft !== "", {
    message: "Discard this draft?",
    confirm: () => true,
  });
  return (
    <div className="flex flex-col gap-density-2 text-sm">
      <textarea
        aria-label="Draft"
        className="rounded-md border border-input bg-background px-2 py-1"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <button
        type="button"
        onClick={() => {
          if (confirmNavigation()) setDraft("");
        }}
      >
        Cancel
      </button>
      <p>{draft ? "Unsaved changes: reloading now shows the browser prompt." : "Clean: nothing is guarded."}</p>
    </div>
  );
}

export const UnsavedChangesGuard: Story = {
  render: () => <GuardedForm />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Clean/)).toBeInTheDocument();
    await userEvent.type(canvas.getByLabelText("Draft"), "hello");
    await expect(canvas.getByText(/Unsaved changes/)).toBeInTheDocument();
  },
};
