import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FilterBar, FilterBarFilterPanel } from "./FilterBar";
import type { FilterBarMultiFilter } from "./filter-bar-multi";
import type { MultiSelectOption } from "./MultiSelect";

const filter = (extra: Partial<FilterBarMultiFilter> = {}): FilterBarMultiFilter => ({
  key: "service", kind: "multi", label: "Service", value: {}, onChange: () => {},
  options: [{ value: "api", label: "api" }, { value: "web", label: "web" }], ...extra,
});
const open = () => fireEvent.focus(screen.getByRole("combobox", { name: "Service" }));
const type = (text: string) => fireEvent.change(screen.getByRole("combobox", { name: "Service" }), { target: { value: text } });
const names = () => screen.getAllByRole("option").map((option) => option.textContent);

describe("a multi filter whose options load on demand", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("asks once each time it opens, however often the host renders", () => {
    const onOpen = vi.fn();
    const { rerender } = render(<FilterBar filters={[filter({ onOpen: () => onOpen() })]} />);
    expect(onOpen).not.toHaveBeenCalled();
    open();
    rerender(<FilterBar filters={[filter({ onOpen: () => onOpen() })]} />);
    act(() => vi.advanceTimersByTime(1000));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("still narrows its loaded options by what is typed when it has no search", () => {
    render(<FilterBar filters={[filter({ onOpen: () => {} })]} />);
    open();
    type("we");
    act(() => vi.advanceTimersByTime(300));
    expect(names()).toEqual(["web"]);
  });

  it("searches while the host keeps rendering new functions", async () => {
    const onSearch = vi.fn(() => Promise.resolve([{ value: "worker", label: "worker" }]));
    const bar = () => <FilterBar filters={[filter({ onSearch: (query) => onSearch(...([query] as unknown as [])) })]} />;
    const { rerender } = render(bar());
    open();
    type("wor");
    for (let i = 0; i < 4; i++) {
      await act(() => vi.advanceTimersByTimeAsync(100));
      rerender(bar());
    }
    expect(onSearch).toHaveBeenCalledExactlyOnceWith("wor");
    expect(names()).toEqual(["worker"]);
  });

  it("drops an answer from the scope it left, and searches the new one", async () => {
    let answerOld: (options: MultiSelectOption[]) => void = () => {};
    const bar = (searchScope: string, onSearch: FilterBarMultiFilter["onSearch"] & {}) =>
      <FilterBar filters={[filter({ options: [], searchScope, onSearch })]} />;
    const { rerender } = render(bar("old", () => new Promise((resolve) => { answerOld = resolve; })));
    open();
    type("wor");
    await act(() => vi.advanceTimersByTimeAsync(300));
    const searchNew = vi.fn(() => Promise.resolve([{ value: "new-worker", label: "new-worker" }]));
    rerender(bar("new", searchNew));
    await act(async () => answerOld([{ value: "old-worker", label: "old-worker" }]));
    expect(screen.queryByText("old-worker")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(300));
    expect(searchNew).toHaveBeenCalledExactlyOnceWith("wor");
    expect(names()).toEqual(["new-worker"]);
  });
});

describe("a multi filter panel", () => {
  it("searches for options and takes typed values", async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    const onSearch = vi.fn(() => Promise.resolve([{ value: "worker", label: "worker" }]));
    render(<FilterBarFilterPanel autoSubmit={false} filter={filter({ onChange, onSearch, allowCustomValue: true })} />);
    type("wor*");
    await act(() => vi.advanceTimersByTimeAsync(300));
    vi.useRealTimers();
    expect(onSearch).toHaveBeenLastCalledWith("wor*");
    expect(names()).toEqual(["worker", 'Add "wor*"']);
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Service" }), { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith({ "wor*": "include" });
  });

  it("says how many options it was not given", () => {
    render(<FilterBarFilterPanel filter={filter({ truncated: true, total: 12 })} />);
    expect(screen.getByText("… and 10 more")).toBeInTheDocument();
  });


  it("asks for its options when it is shown, and says while they load or why they did not", () => {
    const onOpen = vi.fn();
    const { rerender } = render(<FilterBarFilterPanel filter={filter({ options: [], onOpen, loading: true })} />);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Loading options…");
    rerender(<FilterBarFilterPanel filter={filter({ options: [], onOpen, error: "the index is gone" })} />);
    expect(screen.getByRole("alert")).toHaveTextContent("the index is gone");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("has one button per option, which cycles it", () => {
    const onChange = vi.fn();
    render(<FilterBarFilterPanel autoSubmit={false} filter={filter({ onChange })} />);
    fireEvent.click(screen.getByRole("button", { name: "api" }));
    expect(onChange).toHaveBeenLastCalledWith({ api: "include" });
  });
});
