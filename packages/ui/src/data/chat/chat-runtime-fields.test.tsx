import { describe, expect, it, vi } from "vitest";
import {
  MAX_TOKENS_PRESETS,
  chatPermissionField,
  chatRuntimeBarValue,
  maxTokensField,
  parseMaxTokens,
  splitChatRuntimeBarChange,
  withChatBudgetLimit,
} from "./chat-runtime-fields";
import { CLAUDE_PERMISSION_MODE_OPTIONS } from "./types";

const RUNTIME = { mode: "cli", model: "gpt-5", effort: "medium" };

describe("chatRuntimeBarValue", () => {
  it("carries only the cost cap into the bar's budget, never the token cap", () => {
    expect(chatRuntimeBarValue(RUNTIME, { cost: 2, maxTokens: 4096 })).toEqual({
      ...RUNTIME,
      budget: { cost: 2 },
    });
  });

  it("omits the budget when no cost cap is set", () => {
    expect(chatRuntimeBarValue(RUNTIME, { maxTokens: 4096 })).toEqual(RUNTIME);
    expect(chatRuntimeBarValue(RUNTIME, undefined)).toEqual(RUNTIME);
  });
});

describe("splitChatRuntimeBarChange", () => {
  it("reports an effort change as a runtime change only", () => {
    expect(
      splitChatRuntimeBarChange({
        value: { ...RUNTIME, effort: "high", budget: { cost: 2 } },
        runtime: RUNTIME,
        budget: { cost: 2, maxTokens: 4096 },
      }),
    ).toEqual({ runtime: { ...RUNTIME, effort: "high" } });
  });

  it("reports a cost change as a budget change that keeps the token cap", () => {
    expect(
      splitChatRuntimeBarChange({
        value: { ...RUNTIME, budget: { cost: 10 } },
        runtime: RUNTIME,
        budget: { cost: 2, maxTokens: 4096 },
      }),
    ).toEqual({ budget: { cost: 10, maxTokens: 4096 } });
  });

  it("drops the cost key when the cap is cleared, keeping the token cap", () => {
    const result = splitChatRuntimeBarChange({
      value: RUNTIME,
      runtime: RUNTIME,
      budget: { cost: 2, maxTokens: 4096 },
    });
    expect(result).toEqual({ budget: { maxTokens: 4096 } });
    expect(result.budget).not.toHaveProperty("cost");
  });

  it("sets a first cost cap on an empty budget", () => {
    expect(
      splitChatRuntimeBarChange({
        value: { ...RUNTIME, budget: { cost: 5 } },
        runtime: RUNTIME,
        budget: undefined,
      }),
    ).toEqual({ budget: { cost: 5 } });
  });

  it("reports nothing when neither runtime nor cost changed", () => {
    expect(
      splitChatRuntimeBarChange({
        value: { ...RUNTIME, budget: { cost: 2 } },
        runtime: RUNTIME,
        budget: { cost: 2, maxTokens: 4096 },
      }),
    ).toEqual({});
  });

  it("reports both a runtime and a cost change together", () => {
    expect(
      splitChatRuntimeBarChange({
        value: { ...RUNTIME, model: "gpt-5-mini", budget: { cost: 1 } },
        runtime: RUNTIME,
        budget: { cost: 2 },
      }),
    ).toEqual({
      runtime: { ...RUNTIME, model: "gpt-5-mini" },
      budget: { cost: 1 },
    });
  });
});

describe("withChatBudgetLimit", () => {
  it.each([
    ["sets", { cost: 2 }, 4096, { cost: 2, maxTokens: 4096 }],
    ["replaces", { maxTokens: 1024 }, 4096, { maxTokens: 4096 }],
    ["clears", { cost: 2, maxTokens: 4096 }, undefined, { cost: 2 }],
  ])("%s maxTokens", (_name, budget, next, expected) => {
    const result = withChatBudgetLimit(budget, "maxTokens", next);
    expect(result).toEqual(expected);
    if (next === undefined) expect(result).not.toHaveProperty("maxTokens");
  });
});

describe("parseMaxTokens", () => {
  it.each([
    ["8192", 8192],
    [" 4096 ", 4096],
    ["", undefined],
    ["0", undefined],
    ["-5", undefined],
    ["1.5", undefined],
    ["lots", undefined],
  ])("parses %j as %s", (text, expected) => {
    expect(parseMaxTokens(text)).toBe(expected);
  });
});

describe("maxTokensField", () => {
  it("is unset without a cap and offers no limit plus every preset", () => {
    const onChange = vi.fn();
    const field = maxTokensField({ value: undefined, onChange });
    expect(field.isSet).toBe(false);
    expect(field.items).toHaveLength(MAX_TOKENS_PRESETS.length + 1);
    field.items[0]!.onSelect();
    field.items[2]!.onSelect();
    expect(onChange.mock.calls).toEqual([[undefined], [MAX_TOKENS_PRESETS[1]]]);
  });

  it("is set and titled with the cap once one is chosen", () => {
    const field = maxTokensField({ value: 4096, onChange: vi.fn() });
    expect(field.isSet).toBe(true);
    expect(field.title).toBe("Max tokens — 4,096");
  });
});

describe("chatPermissionField", () => {
  it("offers every Claude permission mode and reports the chosen one", () => {
    const onChange = vi.fn();
    const field = chatPermissionField("default", onChange);
    expect(field.items).toHaveLength(CLAUDE_PERMISSION_MODE_OPTIONS.length);
    const target = CLAUDE_PERMISSION_MODE_OPTIONS.at(-1)!;
    field.items.at(-1)!.onSelect();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(target.value);
  });
});
