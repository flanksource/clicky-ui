import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { AISpecRuntimeValue } from "../SpecRuntimeEditor.model";
import { PromptPickerField, type PromptSpecSavePayload } from ".";

vi.mock("../SpecRuntimeEditor", () => ({
  SpecRuntimeEditor: ({ value, onChange }: { value: AISpecRuntimeValue; onChange: (value: AISpecRuntimeValue) => void }) => (
    <>
      <output data-testid="runtime-value">{JSON.stringify(value)}</output>
      <button onClick={() => onChange({ ...value, model: "example-1-sol", mode: "agent" })}>Choose model</button>
    </>
  ),
}));

const models = [
  {
    id: "gpt-5.6-luna",
    provider: "openai",
    label: "GPT-5.6 Luna",
    reasoning: true,
  },
];
const families = [
  {
    id: "codex",
    label: "OpenAI",
    provider: "openai",
    modes: [
      { id: "agent", label: "Codex Agent" },
    ],
  },
];

it("resolves agent:luna while loading and saves the canonical model fields", async () => {
  const raw = "---\nmodel: agent:luna\n---\nReview the change.";
  const loaded = {
    id: "lint.fix",
    scope: "global",
    source: "inline" as const,
    spec: { model: "agent:luna" },
    body: "Review the change.",
    raw,
  };
  const saved = {
    ...loaded,
    spec: { model: "gpt-5.6-luna", mode: "agent" },
  };
  const onChange = vi.fn();
  const saveDetail = vi.fn(async (_payload: PromptSpecSavePayload) => saved);

  render(
    <PromptPickerField
      value={{ inline: raw }}
      onChange={onChange}
      title="Lint fix"
      loadDetail={() => Promise.resolve(loaded)}
      saveDetail={saveDetail}
      models={models}
      families={families}
    />
  );

  const row = await screen.findByRole("button", {
    name: "Edit prompt Lint fix",
  });
  expect(row).toHaveTextContent("GPT-5.6 Luna");
  expect(onChange).not.toHaveBeenCalled();

  fireEvent.click(row);
  expect(await screen.findByTestId("runtime-value")).toHaveTextContent(
    '"model":"gpt-5.6-luna","mode":"agent"'
  );
  fireEvent.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() =>
    expect(saveDetail).toHaveBeenCalledWith({
      source: "inline",
      path: undefined,
      spec: { model: "gpt-5.6-luna", mode: "agent" },
      body: "Review the change.",
      baseRaw: raw,
    })
  );
  expect(onChange).toHaveBeenCalledWith({ inline: raw });
});

it.each([
  ["agent:missing", 0],
  ["agent:sol:high", 3],
] as const)("keeps %s editable and shows the resolution error", async (shortcut, count) => {
  const loaded = {
    id: "lint.fix",
    scope: "global",
    source: "inline" as const,
    spec: { model: shortcut },
    body: "Review the change.",
    raw: `---\nmodel: ${shortcut}\n---\nReview the change.`,
  };
  const onChange = vi.fn();

  const saveDetail = vi.fn(async (_payload: PromptSpecSavePayload) => ({
    ...loaded, spec: { model: "example-1-sol", mode: "agent" },
  }));
  render(
    <PromptPickerField
      value={{ inline: loaded.raw }}
      onChange={onChange}
      title="Lint fix"
      loadDetail={() => Promise.resolve(loaded)}
      saveDetail={saveDetail}
      models={[1, 2, 3].map(n => ({ ...models[0]!, id: `example-${n}-sol` }))}
      families={families}
    />
  );

  const row = await screen.findByRole("button", {
    name: "Edit prompt Lint fix",
  });
  await waitFor(() => expect(row).toBeEnabled());
  expect(row).toHaveTextContent(
    `model shortcut "${shortcut}" matched ${count} catalog models`
  );
  fireEvent.click(row);
  expect(await screen.findByTestId("runtime-value")).toHaveTextContent(shortcut);
  expect(screen.getByRole("dialog")).toHaveTextContent("catalog models");
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Choose model" }));
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(saveDetail).toHaveBeenCalledWith({
    source: "inline", path: undefined, spec: { model: "example-1-sol", mode: "agent" },
    body: loaded.body, baseRaw: loaded.raw,
  }));
});
