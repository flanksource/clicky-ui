import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ChatModel } from "../chat/types";
import { RuntimeBar } from "./RuntimeBar";
import {
  familiesFromRuntimeCatalog,
  type SpecRuntimeFamily,
} from "./runtime-mode";

const FAMILIES: SpecRuntimeFamily[] = [
  {
    id: "claude",
    label: "Claude",
    provider: "anthropic",
    modes: [
      { id: "api", label: "API" },
      { id: "cli", label: "CLI", provider: "anthropic-local" },
    ],
  },
  {
    id: "codex",
    label: "Codex",
    provider: "openai",
    modes: [
      { id: "api", label: "API" },
      { id: "cli", label: "CLI" },
    ],
  },
  {
    id: "custom",
    label: "Custom API",
    provider: "custom",
    modes: [{ id: "api", label: "API" }],
  },
];
const MODELS: ChatModel[] = [
  {
    id: "sonnet-api",
    label: "Sonnet API",
    provider: "anthropic",
    reasoning: true,
  },
  {
    id: "sonnet-cli",
    label: "Sonnet CLI",
    provider: "anthropic-local",
    reasoning: true,
    runtime: { model: "sonnet", mode: "cli" },
  },
  {
    id: "codex-cli",
    label: "Codex CLI",
    provider: "openai",
    reasoning: true,
    runtime: { model: "codex", mode: "cli" },
  },
  {
    id: "unavailable",
    label: "Unavailable model",
    provider: "anthropic-local",
    reasoning: true,
    availability: { state: "not_authenticated" },
  },
];

describe("RuntimeBar mode-first selection", () => {
  it("renders Mode before the combined model picker and filters models across eligible families", () => {
    render(
      <RuntimeBar
        value={{ mode: "cli", model: "sonnet" }}
        onChange={vi.fn()}
        families={FAMILIES}
        models={MODELS}
      />,
    );
    const buttons = within(
      screen.getByRole("group", { name: "Runtime" }),
    ).getAllByRole("button");
    const modelPicker = screen.getByRole("combobox", { name: "Model" });
    expect(buttons[0]).toHaveAttribute("title", "Runtime mode — CLI");
    expect(
      buttons[0]!.compareDocumentPosition(modelPicker) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByTitle("Family — Claude")).not.toBeInTheDocument();

    fireEvent.click(modelPicker);
    const menu = within(screen.getByRole("listbox", { name: "Model" }));
    // Human model names are normalized by shortContextModelName ("Sonnet CLI" -> "Sonnet cli").
    expect(
      menu.getByRole("option", { name: /Sonnet cli/i }),
    ).toBeInTheDocument();
    expect(menu.getByRole("option", { name: /Codex CLI/ })).toBeInTheDocument();
    expect(
      menu.queryByRole("option", { name: /Sonnet API|Unavailable model/i }),
    ).not.toBeInTheDocument();
    expect(menu.queryByText("Custom API")).not.toBeInTheDocument();
  });

  it("selects a model from another family without changing mode or limits", () => {
    const onChange = vi.fn();
    render(
      <RuntimeBar
        value={{ mode: "cli", model: "sonnet", budget: { cost: 2 } }}
        onChange={onChange}
        families={FAMILIES}
        models={MODELS}
      />,
    );
    fireEvent.click(screen.getByTitle("Model — sonnet"));
    fireEvent.mouseDown(screen.getByRole("option", { name: /Codex CLI/ }));
    expect(onChange).toHaveBeenCalledWith({
      mode: "cli",
      model: "codex",
      budget: { cost: 2 },
    });
  });

  it("clears an incompatible model when changing mode", () => {
    const onChange = vi.fn();
    render(
      <RuntimeBar
        value={{ mode: "cli", model: "sonnet", budget: { timeout: "30m" } }}
        onChange={onChange}
        families={FAMILIES}
        models={MODELS}
      />,
    );
    fireEvent.click(screen.getByTitle("Runtime mode — CLI"));
    fireEvent.click(screen.getByRole("menuitem", { name: "API" }));
    expect(onChange).toHaveBeenCalledWith({
      mode: "api",
      budget: { timeout: "30m" },
    });
  });

  it("keeps effort colors in both the inline dropdown and overflow submenu", () => {
    render(
      <RuntimeBar
        value={{ mode: "cli", effort: "medium" }}
        onChange={vi.fn()}
        families={FAMILIES}
        models={MODELS}
      />,
    );
    expect(
      screen.getByTitle("Reasoning effort").querySelector("svg"),
    ).toHaveClass("text-amber-700");
    fireEvent.click(screen.getByTitle("Reasoning effort"));
    expect(
      screen.getByRole("menuitem", { name: "High" }).querySelector("svg")
        ?.parentElement,
    ).toHaveClass("text-orange-700");
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.click(screen.getByTitle("Runtime options"));
    expect(
      screen.getByRole("menuitem", { name: "Effort" }).querySelector("svg")
        ?.parentElement,
    ).toHaveClass("text-amber-700");
    fireEvent.click(screen.getByRole("menuitem", { name: "Effort" }));
    expect(
      screen.getByRole("menuitem", { name: "Medium" }).querySelector("svg")
        ?.parentElement,
    ).toHaveClass("text-amber-700");
  });

  it("keeps unset settings menu-only and edits custom limits through their submenu", () => {
    const onChange = vi.fn();
    render(
      <RuntimeBar
        value={{ mode: "cli" }}
        onChange={onChange}
        families={FAMILIES}
        models={MODELS}
        showTimeout
        showCost
      />,
    );
    expect(screen.queryByTitle("Timeout — no limit")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Budget — no limit")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTitle("Runtime options"));
    expect(
      within(screen.getByRole("menu", { name: "Runtime options" }))
        .getAllByRole("menuitem")
        .map((item) => item.textContent),
    ).toEqual(["Effort", "Budget", "Timeout"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Timeout" }));
    fireEvent.change(
      screen.getByRole("textbox", { name: "Timeout duration" }),
      { target: { value: "45m" } },
    );
    expect(onChange).toHaveBeenCalledWith({
      mode: "cli",
      budget: { timeout: "45m" },
    });
  });
});

// Captain lists a model once for all of a family's local modes, under the agent
// mode, because agent, cli and cmux drive the same model list; the API mode has
// a list of its own.
describe("RuntimeBar modes that share a model list", () => {
  const families = familiesFromRuntimeCatalog([
    {
      family: "claude",
      provider: "anthropic",
      catalogPrefix: "anthropic",
      modes: [
        { mode: "api", kind: "api", catalogProvider: "anthropic", schema: {} },
        {
          mode: "agent",
          kind: "cli",
          catalogProvider: "anthropic",
          schema: {},
        },
        { mode: "cli", kind: "cli", catalogProvider: "anthropic", schema: {} },
        { mode: "cmux", kind: "cli", catalogProvider: "anthropic", schema: {} },
      ],
    },
  ]);
  const models: ChatModel[] = [
    {
      id: "anthropic/claude-sonnet-5-5",
      label: "Claude Sonnet 5.5 API",
      provider: "anthropic",
      reasoning: true,
      runtime: { model: "claude-sonnet-5-5", mode: "api" },
    },
    {
      id: "claude-sonnet-5-5",
      label: "Claude Sonnet 5.5",
      provider: "anthropic",
      reasoning: true,
      runtime: { model: "claude-sonnet-5-5", mode: "agent" },
    },
  ];

  // The picker shortens "Claude Sonnet 5.5 API" to "Sonnet 5.5 api".
  const offered = () => {
    fireEvent.click(screen.getByRole("combobox", { name: "Model" }));
    const options = within(
      screen.getByRole("listbox", { name: "Model" }),
    ).getAllByRole("option");
    const names = options.map((option) => option.textContent ?? "");
    return {
      local: names.filter(
        (name) => /Sonnet 5\.5/.test(name) && !/api/i.test(name),
      ),
      api: names.filter((name) => /Sonnet 5\.5 api/i.test(name)),
    };
  };

  it.each(["agent", "cli", "cmux"])(
    "offers the local models in %s mode, and not the API's",
    (mode) => {
      render(
        <RuntimeBar
          value={{ mode, model: "claude-sonnet-5-5" }}
          onChange={vi.fn()}
          families={families}
          models={models}
        />,
      );
      expect(
        screen.getByRole("combobox", { name: "Model" }),
      ).not.toHaveTextContent("Unavailable selection");
      const { local, api } = offered();
      expect(local).toHaveLength(1);
      expect(api).toEqual([]);
    },
  );

  it("offers only the API's models in API mode", () => {
    render(
      <RuntimeBar
        value={{ mode: "api" }}
        onChange={vi.fn()}
        families={families}
        models={models}
      />,
    );
    const { local, api } = offered();
    expect(api).toHaveLength(1);
    expect(local).toEqual([]);
  });
});
