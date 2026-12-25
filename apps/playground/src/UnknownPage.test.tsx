import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { UnknownPage } from "./UnknownPage";

vi.mock("./PlaygroundShell", () => ({ PlaygroundShell: ({ page, active }: { page: string; active: unknown }) => <output>{`page=${page} loaded=${Boolean(active)}`}</output> }));
vi.mock("./navigation/ArtifactSearch", () => ({ ArtifactSearch: () => null }));
vi.mock("./agent-runs/AgentRunsProvider", () => ({ AgentRunsProvider: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("./prompt-runs/PromptRunsProvider", () => ({ PromptRunsProvider: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("./vocabularies/context", () => ({ useVocabulary: () => ({ vocabulary: undefined }) }));
vi.mock("./comments/useComments", async importOriginal => ({
  ...await importOriginal<typeof import("./comments/useComments")>(),
  useComments: () => ({ comments: [], allComments: [], loading: false, error: null }),
}));

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });

it("says the page is not loaded and offers a reload", () => {
  render(<UnknownPage page="not-loaded" />);
  expect(screen.getByRole("heading", { name: "This page isn't loaded yet" })).toBeTruthy();
  expect(screen.getByText("not-loaded")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reload" })).toBeTruthy();
});

it("keeps the requested page instead of showing another one", () => {
  window.history.replaceState(null, "", "/?page=not-loaded");
  render(<App />);
  expect(screen.getByRole("status").textContent).toBe("page=not-loaded loaded=false");
  expect(window.location.search).toBe("?page=not-loaded");
});
