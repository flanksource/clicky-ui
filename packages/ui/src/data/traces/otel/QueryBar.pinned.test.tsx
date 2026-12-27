import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FilterBar } from "../../../components";
import { FILTER_INPUT_DEBOUNCE_MS } from "../../../components/filter-bar-context";
import { useQueryBar } from "./QueryBar";

function QueryBar(props: Parameters<typeof useQueryBar>[0]) {
  const { spanRows, ...bar } = useQueryBar(props);
  return <><FilterBar {...bar} />{spanRows}</>;
}

it.each([
  { service: "worker", disabled: true },
  { service: "constructor", disabled: false },
  { service: "__proto__", disabled: false },
])("keeps $service selectable unless it is pinned", async ({ service, disabled }) => {
  const onChange = vi.fn();
  render(<QueryBar
    value={{ source: "lab" }}
    pinned={{ services: { worker: "include" } }}
    sources={[{ id: "lab", name: "Lab", type: "opensearch" }]}
    runs={[]}
    lookup={{ offer: filter => ({ options: filter === "services" ? ["constructor", "__proto__"].map(value => ({ value, label: value })) : [], loading: false, truncated: false }), open: () => {}, search: () => Promise.resolve([]) }}
    onChange={onChange}
    onError={vi.fn()}
  />);

  fireEvent.focus(screen.getByRole("combobox", { name: "Service" }));
  const option = screen.getByRole("option", { name: name => name.includes(service) });
  expect(option.getAttribute("aria-disabled") === "true").toBe(disabled);
  expect(option).toHaveAttribute("aria-selected", String(disabled));
  if (disabled) {
    expect(option).toHaveTextContent("Pinned by this page");
    return;
  }

  vi.useFakeTimers();
  try {
    fireEvent.click(option);
    await act(() => vi.advanceTimersByTimeAsync(FILTER_INPUT_DEBOUNCE_MS));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      services: { worker: "include", [service]: "include" }, offset: undefined,
    });
  } finally {
    vi.useRealTimers();
  }
});
