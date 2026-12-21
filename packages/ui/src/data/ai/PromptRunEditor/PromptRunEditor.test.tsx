import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { PromptRunEditor, type PromptRunEditorProps } from ".";
import type { RuntimePreset } from "../runtime-profile";
import { SPEC_RUNTIME_TABS } from "../SpecRuntimeEditor/types";
import type { AIPromptRunValue } from "./model";

const PRESETS: RuntimePreset[] = [
  {
    id: "defaults",
    name: "Defaults",
    scope: "global",
    spec: { model: "anthropic/claude-sonnet-5", mode: "cli" },
  },
  {
    id: "guardrails",
    name: "Guardrails",
    scope: "surface",
    spec: { permissions: { mode: "plan" } },
  },
];

function Harness({
  initial,
  ...props
}: { initial: AIPromptRunValue } & Omit<
  PromptRunEditorProps,
  "value" | "onChange"
>) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <PromptRunEditor value={value} onChange={setValue} {...props} />
      <output data-testid="value-json">{JSON.stringify(value)}</output>
    </>
  );
}

function currentValue(): AIPromptRunValue {
  return JSON.parse(screen.getByTestId("value-json").textContent ?? "{}");
}

/** The runtime bar's ⋮ segment, which carries its tooltip as its title. */
function kebabItems(): string[] {
  fireEvent.click(screen.getAllByTitle("Runtime options").at(-1)!);
  return within(screen.getAllByRole("menu")[0]!)
    .getAllByRole("menuitem")
    .map((item) => item.textContent ?? "");
}

function openAdvanced(): void {
  fireEvent.click(screen.getAllByTitle("Runtime options").at(-1)!);
  fireEvent.click(screen.getByRole("menuitem", { name: "Advanced" }));
}

/** Leaves insufficient measured space for the optional fields. */
function measureNarrow(width: number): () => void {
  const spy = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue({ ...new DOMRect(0, 0, width, 32), width } as DOMRect);
  return () => spy.mockRestore();
}

const VALUE: AIPromptRunValue = {
  variables: { company: "Acme" },
  spec: {
    model: "claude-sonnet-4-6",
    id: "anthropic/claude-sonnet-4-6",
    mode: "api",
    prompt: { user: "Review {{company}}", system: "Be precise" },
    messages: [
      { role: "user", parts: [{ type: "text", text: "preserve me" }] },
    ],
  },
  chat: true,
};

describe("PromptRunEditor", () => {
  it.each([
    { spec: {}, family: "Preset runtime", mode: "cmux" },
    {
      spec: { model: "operator-model", mode: "api" },
      family: "Explicit runtime",
      mode: "API",
    },
  ])(
    "uses resolved preset identity for display while preserving $spec overrides",
    ({ spec, family, mode }) => {
      const initial = { presets: ["defaults"], spec };
      render(
        <Harness
          initial={initial}
          models={[
            {
              id: "preset-model",
              provider: "anthropic",
              label: "Preset model",
              reasoning: true,
            },
            {
              id: "operator-model",
              provider: "openai",
              label: "Operator model",
              reasoning: true,
            },
          ]}
          families={[
            {
              id: "explicit",
              label: "Explicit runtime",
              provider: "openai",
              modes: [{ id: "api", label: "API" }],
            },
            {
              id: "preset",
              label: "Preset runtime",
              provider: "anthropic",
              modes: [{ id: "cmux", label: "cmux" }],
            },
          ]}
          resolution={{
            spec: { model: "preset-model", mode: "cmux" },
            constraints: {},
            trace: [],
          }}
        />,
      );
      const runtime = within(
        screen.getByRole("group", { name: "Runtime 1 controls" }),
      );
      expect(runtime.getByTitle(/^Model —/)).toHaveTextContent(family);
      expect(runtime.getByText(mode)).toBeInTheDocument();
      expect(currentValue()).toEqual(initial);
    },
  );

  it("edits the canonical prompt run request without dropping untouched spec fields", () => {
    const onChange = vi.fn();
    render(<PromptRunEditor value={VALUE} onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("User prompt"), {
      target: { value: "Reconcile {{company}}" },
    });

    expect(onChange).toHaveBeenLastCalledWith({
      ...VALUE,
      spec: {
        ...VALUE.spec,
        prompt: {
          ...VALUE.spec?.prompt,
          user: "Reconcile {{company}}",
        },
      },
    });
  });

  it("switches between single and multi-model runs from the mode control", () => {
    render(<Harness initial={VALUE} />);

    expect(screen.getByRole("radio", { name: "Single model" })).toBeChecked();
    expect(
      screen.queryByRole("button", { name: "Add runtime" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Multi-model" }));

    expect(currentValue()).toEqual({
      ...VALUE,
      runtimes: [
        {
          model: "claude-sonnet-4-6",
          id: "anthropic/claude-sonnet-4-6",
          mode: "api",
        },
        { mode: "api" },
      ],
    });
    expect(
      screen.queryByRole("button", { name: /Remove runtime/ }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add runtime" }));

    expect(currentValue().runtimes).toHaveLength(3);
    expect(
      screen.getByRole("button", { name: "Remove runtime 3" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Single model" }));

    expect(currentValue()).toEqual(VALUE);
  });

  it("keeps timeout shared when switching from single to multi-model bars", () => {
    render(<Harness initial={VALUE} />);

    fireEvent.click(
      within(
        screen.getByRole("group", { name: "Runtime 1 controls" }),
      ).getByTitle("Runtime options"),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Timeout" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /^1h/ }));

    expect(currentValue()).toEqual({
      ...VALUE,
      spec: { ...VALUE.spec, budget: { timeout: "1h" } },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Multi-model" }));

    expect(screen.getAllByTitle(/^Timeout/)).toHaveLength(1);
  });

  it("renders no profile picker or recent runtimes unless the host supplies them", () => {
    render(
      <PromptRunEditor value={VALUE} onChange={vi.fn()} recentRuntimes={[]} />,
    );

    expect(
      screen.queryByRole("combobox", { name: "Runtime profile" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "Recently used runtimes" }),
    ).not.toBeInTheDocument();
  });

  describe("recently used runtimes", () => {
    const RECENT = [
      { model: "openai/gpt-5.5", mode: "agent", effort: "high" },
      {
        model: "claude-sonnet-4-6",
        id: "anthropic/claude-sonnet-4-6",
        mode: "api",
      },
    ];
    const MODELS = [
      {
        id: "openai/gpt-5.5",
        provider: "openai",
        label: "GPT-5.5",
        reasoning: true,
      },
    ];
    const INITIAL: AIPromptRunValue = {
      ...VALUE,
      spec: { ...VALUE.spec, budget: { timeout: "30m" } },
    };
    const recentChips = () =>
      within(
        screen.getByRole("list", { name: "Recently used runtimes" }),
      ).getAllByRole("button");

    it("lists them under the runtime bar and applies one to the single runtime, keeping its limits", () => {
      render(
        <Harness initial={INITIAL} models={MODELS} recentRuntimes={RECENT} />,
      );

      expect(recentChips().map((chip) => chip.textContent)).toEqual([
        "GPT-5.5·Codex Agent·High",
        "claude-sonnet-4-6·Claude API",
      ]);

      fireEvent.click(recentChips()[0]!);

      const { model: _model, id: _id, mode: _mode, ...rest } = INITIAL.spec!;
      expect(currentValue()).toEqual({
        ...INITIAL,
        spec: { ...rest, ...RECENT[0] },
      });
    });

    it("adds one as another comparison row in multi-model mode", () => {
      render(
        <Harness initial={INITIAL} models={MODELS} recentRuntimes={RECENT} />,
      );

      fireEvent.click(screen.getByRole("radio", { name: "Multi-model" }));
      fireEvent.click(recentChips()[0]!);

      expect(currentValue().runtimes).toEqual([
        {
          model: "claude-sonnet-4-6",
          id: "anthropic/claude-sonnet-4-6",
          mode: "api",
        },
        { mode: "api" },
        RECENT[0],
      ]);
    });
  });

  it("adds a host-defined verification fence through the runtime spec modal", () => {
    const initial: AIPromptRunValue = {
      ...VALUE,
      spec: {
        ...VALUE.spec,
        workflow: {
          verify: { fixture: "# Verification\n", commands: ["check-policy"] },
        },
      },
    };
    render(
      <Harness
        initial={initial}
        specSections={["verify"]}
        fixtureSchemas={{
          "yaml contract": {
            type: "object",
            properties: { policy: { type: "string" } },
          },
        }}
      />,
    );

    openAdvanced();
    fireEvent.click(screen.getByText("Add fence"));
    fireEvent.click(screen.getByRole("menuitem", { name: "yaml contract" }));

    expect(currentValue()).toEqual({
      ...initial,
      spec: {
        ...initial.spec,
        workflow: {
          verify: {
            fixture: "# Verification\n```yaml contract\n{}\n```\n",
            commands: ["check-policy"],
          },
        },
      },
    });
  });

  it("selects presets on the runtime bar and orders them in the presets modal", () => {
    render(<Harness initial={VALUE} presets={PRESETS} />);

    fireEvent.click(screen.getByTitle("Runtime options"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Presets" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Defaults/ }));
    fireEvent.click(screen.getByTitle("Runtime options"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Presets" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Guardrails/ }));
    const appliedSpec = {
      mode: "cli",
      model: "anthropic/claude-sonnet-5",
      prompt: VALUE.spec?.prompt,
      messages: VALUE.spec?.messages,
      permissions: { mode: "plan" },
    };
    expect(currentValue()).toEqual({
      ...VALUE,
      spec: appliedSpec,
      presets: ["defaults", "guardrails"],
    });

    fireEvent.click(screen.getByTitle("Runtime options"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Presets" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Reorder presets…" }));
    fireEvent.click(screen.getByRole("button", { name: "Move Guardrails up" }));
    expect(currentValue()).toEqual({
      ...VALUE,
      spec: appliedSpec,
      presets: ["guardrails", "defaults"],
    });
    expect(screen.queryByText(/profile/i)).not.toBeInTheDocument();
  });

  it("sets the permission posture from the runtime bar without opening the spec", () => {
    render(<Harness initial={VALUE} />);

    fireEvent.click(screen.getByTitle("Runtime options"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Permission mode" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /^Plan/ }));

    expect(currentValue()).toEqual({
      ...VALUE,
      spec: { ...VALUE.spec, permissions: { mode: "plan" } },
    });
  });

  it("collapses the bar fields into the ⋮ menu when the column is narrow", () => {
    const restore = measureNarrow(320);
    try {
      render(<Harness initial={VALUE} presets={PRESETS} />);

      expect(screen.queryByTitle(/^Presets/)).not.toBeInTheDocument();
      expect(kebabItems()).toEqual([
        "Effort",
        "Permission mode",
        "Source",
        "Commit",
        "Budget",
        "Timeout",
        "Presets",
        "Advanced",
      ]);
    } finally {
      restore();
    }
  });

  it("renders the spec-level actions once across multi-model runtime rows", () => {
    render(<Harness initial={{ ...VALUE, runtimes: [{}, {}] }} />);

    expect(screen.getAllByRole("group", { name: /^Runtime \d$/ })).toHaveLength(
      2,
    );
    const specOptions = screen.getAllByTitle("Runtime options").at(-1)!;
    fireEvent.click(specOptions);
    expect(screen.getAllByRole("menuitem", { name: "Advanced" })).toHaveLength(
      1,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    for (const runtime of screen.getAllByRole("group", {
      name: /^Runtime \d controls$/,
    })) {
      fireEvent.click(within(runtime).getByTitle("Runtime options"));
      expect(
        screen.queryByRole("menuitem", { name: "Advanced" }),
      ).not.toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });
    }
  });

  describe("with spec tabs", () => {
    it("hides the variables block when the prompt declares no inputs", () => {
      render(<Harness initial={VALUE} specTabs={SPEC_RUNTIME_TABS} variablesSchema={{ type: "object", properties: {} }} />);
      expect(screen.queryByText("Variables")).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Variables JSON")).not.toBeInTheDocument();
    });

    it("edits declared variables with schema fields", () => {
      render(<Harness initial={VALUE} specTabs={SPEC_RUNTIME_TABS} variablesSchema={{
        type: "object", properties: { company: { type: "string", title: "Company" } },
      }} />);
      fireEvent.change(screen.getByDisplayValue("Acme"), { target: { value: "Example" } });
      expect(currentValue().variables).toEqual({ company: "Example" });
      expect(screen.queryByLabelText("Variables JSON")).not.toBeInTheDocument();
    });

    it("leads with the prompt tab and edits the system prompt inline instead of through the modal", () => {
      render(<Harness initial={VALUE} specTabs={SPEC_RUNTIME_TABS} />);

      expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
        "User prompt",
        "System Prompt",
        "Environment",
        "Permissions",
        "Model",
        "Workflow",
      ]);
      expect(screen.getByLabelText("Variables JSON")).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "User prompt" })).toHaveValue(
        "Review {{company}}",
      );
      expect(kebabItems()).toEqual([
        "Effort",
        "Permission mode",
        "Source",
        "Commit",
        "Budget",
        "Timeout",
      ]);
      fireEvent.keyDown(document, { key: "Escape" });
      expect(
        screen.queryByTitle(/^Permission posture/),
      ).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("tab", { name: "System Prompt" }));

      expect(
        screen.queryByRole("textbox", { name: "User prompt" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText("User override")).not.toBeInTheDocument();
      fireEvent.change(screen.getByLabelText("System"), {
        target: { value: "Be terse" },
      });

      expect(currentValue()).toEqual({
        ...VALUE,
        spec: {
          ...VALUE.spec,
          prompt: { user: "Review {{company}}", system: "Be terse" },
        },
      });
    });

    it.each(["Single model", "Multi-model"])(
      "keeps primary controls and token/turn limits out of the model tab in %s mode",
      (mode) => {
        render(<Harness initial={VALUE} specTabs={SPEC_RUNTIME_TABS} />);

        fireEvent.click(screen.getByRole("radio", { name: mode }));
        fireEvent.click(screen.getByRole("tab", { name: "Model" }));

        const model = screen.getByRole("region", { name: "Model" });
        expect(
          within(model).queryByRole("group", { name: "Runtime" }),
        ).not.toBeInTheDocument();
        for (const field of [
          "Max cost (USD)",
          "Timeout",
          "Max tokens",
          "Max turns",
        ])
          expect(within(model).queryByText(field)).not.toBeInTheDocument();
      },
    );

    it("rejects spec tabs combined with spec sections", () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect(() =>
        render(
          <PromptRunEditor
            value={VALUE}
            onChange={vi.fn()}
            specTabs={SPEC_RUNTIME_TABS}
            specSections={["model"]}
          />,
        ),
      ).toThrow("pass either specSections or specTabs");
    });
  });
});
