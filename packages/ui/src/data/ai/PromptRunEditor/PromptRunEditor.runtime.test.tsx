import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { PromptRunEditor, type PromptRunEditorProps } from ".";
import type { RuntimePreset } from "../runtime-profile";
import type { AIPromptRunValue } from "./model";

const INITIAL: AIPromptRunValue = {
  variables: { tenant: "acme" },
  chat: true,
  spec: { mode: "api", effort: "medium", prompt: { user: "Keep this prompt" } },
};
const PRESET: RuntimePreset = {
  id: "review",
  name: "Review",
  scope: "surface",
  spec: {
    mode: "api",
    model: "review-model",
    effort: "high",
    permissions: { mode: "plan" },
  },
};

function Harness({
  initial = INITIAL,
  ...props
}: Omit<PromptRunEditorProps, "value" | "onChange"> & {
  initial?: AIPromptRunValue;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <PromptRunEditor value={value} onChange={setValue} {...props} />
      <output>{JSON.stringify(value)}</output>
    </>
  );
}

function currentValue(): AIPromptRunValue {
  return JSON.parse(screen.getByRole("status").textContent!);
}

function openMenu(name: string) {
  fireEvent.click(screen.getAllByTitle("Runtime options").at(-1)!);
  fireEvent.click(screen.getByRole("menuitem", { name }));
}

describe("PromptRunEditor runtime bar", () => {
  const sandboxCatalog = {
    kinds: [{ kind: "substrate", modes: ["cli"], backends: [{ name: "beta" }] }],
  } satisfies PromptRunEditorProps["sandboxCatalog"];

  it("blocks workspaces for a checkout inherited from the resolved spec", () => {
    render(<Harness sandboxCatalog={sandboxCatalog} resolution={{
      spec: { mode: "api", setup: { checkout: { mode: "remote" } } },
      constraints: {},
      trace: [],
    }} />);
    fireEvent.click(screen.getByTitle("Runtime mode — API"));
    expect(screen.getByRole("menuitem", { name: "beta" })).toBeDisabled();
  });

  it("rejects incompatible comparison modes and recent runtimes while keeping the shared workspace", () => {
    const initial: AIPromptRunValue = {
      spec: { mode: "cli", sandbox: { mode: "substrate", backend: "beta" } },
      runtimes: [{ mode: "cli" }, { mode: "cli" }],
    };
    render(<Harness initial={initial} sandboxCatalog={sandboxCatalog} recentRuntimes={[{ mode: "api" }]} />);
    expect(screen.getByText("Run workspace · beta")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("group", { name: "Runtime 2" })).getByTitle("Runtime mode — CLI"));
    fireEvent.click(screen.getByRole("menuitem", { name: "API" }));
    expect(screen.getByRole("alert")).toHaveTextContent("beta does not support runtime 2 in api mode");
    fireEvent.click(screen.getByRole("button", { name: /Default model.*API/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("beta does not support runtime 3 in api mode");
    expect(currentValue()).toEqual(initial);
  });

  it("shows an inherited workspace and checks the mode of a model-only recent runtime", () => {
    const initial = { spec: {} };
    render(<Harness initial={initial} sandboxCatalog={sandboxCatalog}
      resolution={{
        spec: { mode: "cli", sandbox: { mode: "substrate", backend: "beta" } },
        constraints: {},
        trace: [],
      }}
      recentRuntimes={[{ model: "api:claude-sonnet-4-6" }]}
    />);
    expect(screen.getByTitle("Runtime mode — beta")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /api:claude-sonnet-4-6/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("beta does not support runtime 1 in api mode");
    expect(currentValue()).toEqual(initial);
  });
  it("uses the resolved model's permission catalog for an unspecified identity", () => {
    render(
      <Harness
        initial={{ spec: {} }}
        models={[
          { id: "resolved-model", provider: "openai", label: "Resolved model" },
        ]}
        families={[
          {
            id: "claude",
            label: "Claude",
            provider: "anthropic",
            modes: [{ id: "agent", label: "Agent" }],
          },
          {
            id: "codex",
            label: "Codex",
            provider: "openai",
            modes: [{ id: "agent", label: "Agent" }],
          },
        ]}
        resolution={{
          spec: { mode: "agent", model: "resolved-model" },
          constraints: {},
          trace: [],
        }}
      />,
    );
    openMenu("Permission mode");
    expect(
      screen.getByRole("menuitem", { name: "Read only" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Manual" }),
    ).not.toBeInTheDocument();
    expect(currentValue()).toEqual({ spec: {} });
  });
  it("edits Source and Commit without dropping prompt or run fields", () => {
    render(<Harness />);
    openMenu("Source");
    fireEvent.click(screen.getByRole("menuitem", { name: "HEAD" }));
    openMenu("Commit");
    fireEvent.click(screen.getByRole("menuitem", { name: "Never" }));
    expect(currentValue()).toEqual({
      ...INITIAL,
      spec: {
        ...INITIAL.spec,
        setup: {
          checkout: {
            worktree: {
              mode: "none",
              base: "",
              path: "",
              prefix: "",
              keep: false,
            },
          },
        },
        workflow: { commits: [] },
      },
    });
  });

  it.each([
    { name: "single", runtimes: undefined },
    { name: "multi", runtimes: [{ mode: "api" }, { mode: "api" }] },
  ])(
    "hides Source in $name-model mode without touching the worktree choice",
    ({ runtimes }) => {
      const setup = { checkout: { worktree: { mode: "new" as const } } };
      const initial: AIPromptRunValue = {
        ...INITIAL,
        ...(runtimes ? { runtimes } : {}),
        spec: { ...INITIAL.spec, setup },
      };
      render(<Harness initial={initial} hideSource />);
      expect(screen.queryByTitle(/^Source —/)).not.toBeInTheDocument();
      // The options menu stays: it still offers the other run settings.
      fireEvent.click(screen.getAllByTitle("Runtime options").at(-1)!);
      expect(screen.getByRole("menuitem", { name: "Commit" })).toBeInTheDocument();
      expect(
        screen.queryByRole("menuitem", { name: "Source" }),
      ).not.toBeInTheDocument();
      expect(currentValue().spec?.setup).toEqual(setup);
    },
  );

  it("applies preset settings to the first multi-model row and preserves the other row", () => {
    const second = { mode: "api", model: "second-model" };
    render(
      <Harness
        initial={{
          ...INITIAL,
          runtimes: [{ mode: "api", model: "first-model" }, second],
        }}
        presets={[PRESET]}
      />,
    );
    openMenu("Presets");
    fireEvent.click(screen.getByRole("menuitem", { name: "Review" }));
    expect(currentValue()).toEqual({
      ...INITIAL,
      presets: [PRESET.id],
      spec: { ...INITIAL.spec, ...PRESET.spec },
      runtimes: [
        { mode: "api", model: "review-model", effort: "high" },
        second,
      ],
    });
  });

  it("saves only the authored bar settings through the host callback", async () => {
    const create = vi.fn(async (draft: RuntimePreset) => ({
      ...draft,
      id: "saved",
    }));
    render(<Harness presets={[]} onCreatePreset={create} />);
    openMenu("Save as preset…");
    const dialog = screen.getByRole("dialog", { name: "Save as preset" });
    expect(
      within(dialog).getByRole("region", { name: "Preset settings" }),
    ).not.toHaveTextContent("Keep this prompt");
    fireEvent.change(screen.getByLabelText("Preset name"), {
      target: { value: "Review defaults" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save preset" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(create).toHaveBeenCalledWith({
      id: expect.any(String),
      name: "Review defaults",
      scope: "surface",
      presets: [],
      spec: { mode: "api", effort: "medium" },
    });
    expect(currentValue()).toEqual({ ...INITIAL, presets: ["saved"] });
  });

  it("respects the allowed spec sections in a verification editor", () => {
    render(<Harness specSections={["model", "permissions", "verify"]} />);
    fireEvent.click(screen.getByTitle("Runtime options"));
    expect(
      screen.queryByRole("menuitem", { name: "Source" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: "Commit" }),
    ).not.toBeInTheDocument();
  });
});
