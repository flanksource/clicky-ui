import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ChatModel } from "../chat/types";
import { RuntimeBar, type RuntimeBarValue } from "./RuntimeBar";
import type { RuntimeBarSandbox, RuntimeBarWorkspace } from "./RuntimeBar.workspace";
import type { SpecRuntimeFamily } from "./runtime-mode";

const FAMILIES: SpecRuntimeFamily[] = [
  {
    id: "claude",
    label: "Claude",
    provider: "anthropic",
    modes: [
      { id: "cli", label: "CLI" },
      { id: "agent", label: "Agent" },
      { id: "api", label: "API" },
    ],
  },
];
const MODELS: ChatModel[] = [
  { id: "sonnet", label: "Sonnet", provider: "anthropic", reasoning: false },
];
const WORKSPACES: RuntimeBarWorkspace[] = [
  { name: "beta", modes: ["agent", "cli"] },
  { name: "prod", label: "Production" },
];

function renderBar(
  value: RuntimeBarValue & { sandbox?: RuntimeBarSandbox },
  extra: { hosted?: boolean; workspaces?: RuntimeBarWorkspace[] } = {},
) {
  const onChange = vi.fn();
  render(
    <RuntimeBar
      value={value}
      onChange={onChange}
      models={MODELS}
      families={FAMILIES}
      workspaces={extra.workspaces ?? WORKSPACES}
      {...(extra.hosted ? { hosted: true } : {})}
    />,
  );
  return onChange;
}

function modeMenuItems(title: string) {
  fireEvent.click(screen.getByTitle(title));
  return within(screen.getByRole("menu", { name: "Runtime mode" }))
    .getAllByRole("menuitem")
    .map((item) => item.textContent);
}

describe("RuntimeBar substrate workspaces", () => {
  it("lists the catalog modes, then one entry per substrate backend", () => {
    renderBar({ mode: "cli" });
    expect(modeMenuItems("Runtime mode — CLI")).toEqual([
      "CLI",
      "Agent",
      "API",
      "beta",
      "Production",
    ]);
  });

  it("runs in a workspace by naming its backend, keeping a mode it serves", () => {
    const onChange = renderBar({ mode: "cli" });
    fireEvent.click(screen.getByTitle("Runtime mode — CLI"));
    fireEvent.click(screen.getByRole("menuitem", { name: "beta" }));
    expect(onChange).toHaveBeenCalledWith({
      mode: "cli",
      sandbox: { mode: "substrate", backend: "beta" },
    });
  });

  it("moves to the first mode a workspace serves when the current one is not", () => {
    const onChange = renderBar({ mode: "api" });
    fireEvent.click(screen.getByTitle("Runtime mode — API"));
    fireEvent.click(screen.getByRole("menuitem", { name: "beta" }));
    expect(onChange).toHaveBeenCalledWith({
      mode: "agent",
      sandbox: { mode: "substrate", backend: "beta" },
    });
  });

  it("shows the selected workspace and leaves it when a local mode is picked", () => {
    const onChange = renderBar({
      mode: "cli",
      sandbox: { mode: "substrate", backend: "prod" },
    });
    fireEvent.click(screen.getByTitle("Runtime mode — Production"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Agent" }));
    expect(onChange).toHaveBeenCalledWith({ mode: "agent" });
  });

  it("names a substrate backend the host did not list instead of hiding it", () => {
    renderBar({ mode: "cli", sandbox: { mode: "substrate", backend: "gone" } });
    expect(screen.getByTitle("Runtime mode — gone")).toBeInTheDocument();
  });

  it("keeps the authored workspace when the host offers no workspace choices", () => {
    const sandbox = { mode: "substrate", backend: "beta" };
    const onChange = renderBar({ mode: "cli", sandbox }, { workspaces: [] });
    fireEvent.click(screen.getByTitle("Runtime mode — beta"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Agent" }));
    expect(onChange).toHaveBeenCalledWith({ mode: "agent", sandbox });
  });

  it("offers only the API and workspaces when hosted", () => {
    renderBar({ mode: "api" }, { hosted: true });
    expect(modeMenuItems("Runtime mode — API")).toEqual([
      "API",
      "beta",
      "Production",
    ]);
  });
});
