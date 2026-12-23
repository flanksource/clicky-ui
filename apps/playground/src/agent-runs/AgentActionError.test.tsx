import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AgentRunsProvider, useAgentRuns } from "./AgentRunsProvider";
import { fetchAgentSessions, fetchCaptainSessions, updateAgentSessionSettings, type AgentSessionsView } from "./agent-runs-api";

vi.mock("./agent-runs-api", async importOriginal => ({
  ...await importOriginal<typeof import("./agent-runs-api")>(),
  fetchAgentSessions: vi.fn(),
  fetchCaptainSessions: vi.fn(),
  updateAgentSessionSettings: vi.fn(),
}));

const DATA: AgentSessionsView = { settings: { grouping: "shared" }, sessions: [], pages: {} };

beforeEach(() => {
  vi.mocked(fetchAgentSessions).mockResolvedValue(DATA);
  vi.mocked(fetchCaptainSessions).mockResolvedValue([]);
});
afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); });

function Probe() {
  const agents = useAgentRuns();
  return <>
    <button onClick={() => agents.changeSettings({ grouping: "page" })}>Group by page</button>
    <p>load error: {agents.error ?? "none"}</p>
  </>;
}
const mount = () => render(<AgentRunsProvider runAgent={vi.fn()}><Probe /></AgentRunsProvider>);
const poll = () => act(async () => { window.dispatchEvent(new Event("focus")); });

it("keeps a failed action on screen through later polls until it is dismissed", async () => {
  vi.mocked(updateAgentSessionSettings).mockRejectedValue(new Error("Settings are read only"));
  mount();
  await waitFor(() => expect(fetchAgentSessions).toHaveBeenCalledTimes(1));

  fireEvent.click(screen.getByRole("button", { name: "Group by page" }));
  const dialog = await screen.findByRole("dialog", { name: "Agent action failed" });
  expect(dialog.textContent).toContain("Settings are read only");

  const reads = vi.mocked(fetchAgentSessions).mock.calls.length;
  await poll();
  await waitFor(() => expect(vi.mocked(fetchAgentSessions).mock.calls.length).toBeGreaterThan(reads));
  expect(screen.getByRole("dialog", { name: "Agent action failed" }).textContent).toContain("Settings are read only");
  expect(screen.getByText("load error: none")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Agent action failed" })).toBeNull());
});

it("reports a failed load as a load error that the next good poll clears", async () => {
  vi.mocked(fetchAgentSessions).mockRejectedValueOnce(new Error("captain is down"));
  mount();
  await screen.findByText("load error: captain is down");
  expect(screen.queryByRole("dialog", { name: "Agent action failed" })).toBeNull();

  await poll();
  await screen.findByText("load error: none");
});
