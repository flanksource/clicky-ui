import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FILTER_INPUT_DEBOUNCE_MS, FilterBarContext } from "./filter-bar-context";
import {
  useDebouncedMultiDraft,
  type FilterBarMultiFilterMode,
} from "./filter-bar-field-utils";

type Value = Record<string, FilterBarMultiFilterMode>;

function renderDraft(value: Value, { autoSubmit, transient = false }: { autoSubmit: boolean; transient?: boolean }) {
  const onChange = vi.fn();
  const hook = renderHook(
    (props: { value: Value }) => useDebouncedMultiDraft(props.value, onChange, { transient }),
    {
      initialProps: { value },
      wrapper: ({ children }) => (
        <FilterBarContext.Provider value={{ autoSubmit, compact: false }}>
          {children}
        </FilterBarContext.Provider>
      ),
    },
  );
  return { ...hook, onChange };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("controlled multi-filter draft", () => {
  it("accepts an external clear without emitting the previous selection", () => {
    const { result, rerender, onChange } = renderDraft({ error: "exclude" }, { autoSubmit: false });
    rerender({ value: {} });
    expect(result.current[0]).toEqual({});
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps the debounce running while the host rebuilds an equal value", () => {
    vi.useFakeTimers();
    const { result, rerender, onChange } = renderDraft({ error: "exclude" }, { autoSubmit: true });
    act(() => result.current[1]({ error: "include" }));
    act(() => vi.advanceTimersByTime(FILTER_INPUT_DEBOUNCE_MS - 1));
    rerender({ value: { error: "exclude" } });
    expect(onChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onChange.mock.calls).toEqual([[{ error: "include" }]]);
  });

  it("drops a pending edit when the host changes the value", () => {
    vi.useFakeTimers();
    const { result, rerender, onChange } = renderDraft({ error: "exclude" }, { autoSubmit: true });
    act(() => result.current[1]({ error: "include" }));
    rerender({ value: { warn: "include" } });
    act(() => vi.advanceTimersByTime(FILTER_INPUT_DEBOUNCE_MS));
    expect(result.current[0]).toEqual({ warn: "include" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("returns a transient draft to the host's value once it is emitted", () => {
    vi.useFakeTimers();
    const { result, onChange } = renderDraft({}, { autoSubmit: true, transient: true });
    act(() => result.current[1]({ error: "include" }));
    act(() => vi.advanceTimersByTime(FILTER_INPUT_DEBOUNCE_MS * 2));
    expect(result.current[0]).toEqual({});
    expect(onChange.mock.calls).toEqual([[{ error: "include" }]]);
  });
});
