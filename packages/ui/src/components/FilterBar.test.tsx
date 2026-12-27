import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { vi } from "vitest";
import {
  FilterBar,
  FilterBarFilterPanel,
  type FilterBarFilter,
} from "./FilterBar";

function rect(width: number): DOMRect {
  return {
    width,
    height: 32,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: 32,
    toJSON: () => ({}),
  } as DOMRect;
}

function mockFilterBarWidths({
  listWidth,
  itemWidths,
  triggerWidth = 44,
  rowWidth = 1_200,
}: {
  listWidth: () => number;
  itemWidths: Record<string, number>;
  triggerWidth?: number;
  rowWidth?: number;
}) {
  const original = HTMLElement.prototype.getBoundingClientRect;
  return vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function () {
      if (this instanceof HTMLElement) {
        if (this.getAttribute("data-slot") === "filter-bar") return rect(rowWidth);
        if (this.hasAttribute("data-filter-bar-list")) return rect(listWidth());
        const itemKey = this.getAttribute("data-filter-bar-item");
        if (itemKey) return rect(itemWidths[itemKey] ?? 120);
        if (/^(More )?filters$/.test(this.getAttribute("aria-label") ?? ""))
          return rect(triggerWidth);
      }
      return original.call(this);
    });
}

// Answers each `(max-width: Npx)` query against a viewport width, so a test can
// sit in the band between the sheet and `md` breakpoints where the two queries
// disagree; a single boolean for every query cannot express that band. Any
// other query (reduced motion, colour scheme) answers false, the library's own
// safe default.
function mockMatchMedia(viewportWidth: number) {
  return vi.spyOn(window, "matchMedia").mockImplementation((query: string) => {
    const maxWidth = /\(max-width:\s*(\d+)px\)/.exec(query);
    return {
      matches: maxWidth ? viewportWidth <= Number(maxWidth[1]) : false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    } as MediaQueryList;
  });
}

const PHONE_WIDTH = 390;
const TABLET_WIDTH = 700;
const DESKTOP_WIDTH = 1280;

describe("FilterBar", () => {
  it("bounds a duration with an expression", () => {
    const onChange = vi.fn();
    render(
      <FilterBarFilterPanel
        autoSubmit={false}
        filter={{
          key: "latency",
          kind: "duration",
          label: "Latency",
          unit: "ms",
          value: { min: "500", minOperator: ">", minUnit: "ms" },
          onChange,
        }}
      />,
    );

    expect(screen.queryByLabelText("Latency minimum slider")).not.toBeInTheDocument();
    const minimum = screen.getByLabelText("Latency minimum");
    expect(minimum).toHaveValue(">500ms");
    fireEvent.change(minimum, { target: { value: "2s" } });
    fireEvent.blur(minimum);
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ min: "2", minOperator: ">=", minUnit: "s" });
  });

  it("picks one duration for a fixed-duration filter", () => {
    const onChange = vi.fn();
    render(<FilterBar filters={[{ key: "for", kind: "fixed-duration", label: "Capture for", value: "5m", presets: ["1m", "5m"], onChange }]} />);
    const trigger = screen.getByRole("button", { name: "Capture for filter" });
    expect(trigger).toHaveTextContent("Capture for5m");
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("button", { name: "Capture for 1m" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("1m");
  });

  it("commits a cleared search immediately and cancels the pending query", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();

    function ControlledSearch() {
      const [value, setValue] = useState("SELEC");
      return (
        <FilterBar
          search={{
            value,
            onChange: (next) => {
              onSearch(next);
              setValue(next);
            },
          }}
        />
      );
    }

    render(<ControlledSearch />);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "SELECT" } });
    fireEvent.change(search, { target: { value: "" } });

    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSearch).toHaveBeenLastCalledWith("");
    act(() => vi.advanceTimersByTime(500));
    expect(onSearch).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("exposes the shared filter bar styling slot", () => {
    const { container } = render(<FilterBar />);

    expect(
      container.querySelector('[data-slot="filter-bar"]'),
    ).toBeInTheDocument();
  });

  it("renders native search, filters, and range controls", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const onStatus = vi.fn();
    const onOwner = vi.fn();
    const onRestarts = vi.fn();
    const onTimeRange = vi.fn();
    const onDateRange = vi.fn();

    render(
      <FilterBar
        search={{
          value: "",
          onChange: onSearch,
          placeholder: "Search traces…",
        }}
        filters={[
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: { healthy: "include" },
            onChange: onStatus,
            options: [
              { value: "healthy", label: "Healthy" },
              { value: "degraded", label: "Degraded" },
            ],
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            description: "Filter by owner team",
            value: "",
            onChange: onOwner,
            placeholder: "platform",
          },
          {
            key: "restarts",
            kind: "number",
            label: "Restarts",
            value: { min: "", max: "" },
            domainMin: 0,
            domainMax: 6,
            onChange: onRestarts,
          },
        ]}
        timeRange={{
          from: "now-24h",
          to: "now",
          onApply: onTimeRange,
          presets: [{ label: "Last 1 hour", from: "now-1h", to: "now" }],
        }}
        dateRange={{
          from: "",
          to: "",
          onApply: onDateRange,
          presets: [{ label: "Today", from: "2026-04-21", to: "2026-04-21" }],
        }}
      />,
    );

    fireEvent.change(
      screen.getByRole("searchbox", { name: /search traces/i }),
      {
        target: { value: "api" },
      },
    );
    expect(onSearch).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onSearch).toHaveBeenCalledWith("api");

    expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("+1");

    fireEvent.change(screen.getByLabelText("Owner"), {
      target: { value: "platform" },
    });
    expect(screen.getByLabelText("Owner").closest("label")).toHaveAttribute(
      "title",
      "Filter by owner team",
    );
    expect(onOwner).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onOwner).toHaveBeenCalledWith("platform");

    fireEvent.click(screen.getByRole("button", { name: /restarts filter/i }));
    fireEvent.change(screen.getByLabelText("Restarts minimum"), {
      target: { value: "2" },
    });
    expect(onRestarts).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onRestarts).toHaveBeenCalledWith({ min: "2", max: "" });

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    expect(screen.queryByText("Quick ranges")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Time range from"), {
      target: { value: "now-1h" },
    });
    fireEvent.change(screen.getByLabelText("Time range to"), {
      target: { value: "now" },
    });
    fireEvent.click(screen.getByRole("button", { name: /apply/i }));
    expect(onTimeRange).toHaveBeenCalledWith("now-1h", "now");

    fireEvent.click(screen.getByRole("button", { name: /date range filter/i }));
    expect(screen.queryByText("Quick ranges")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Date range from"), {
      target: { value: "2026-04-21" },
    });
    fireEvent.change(screen.getByLabelText("Date range to"), {
      target: { value: "2026-04-21" },
    });
    fireEvent.click(screen.getByRole("button", { name: /apply/i }));
    expect(onDateRange).toHaveBeenCalledWith("2026-04-21", "2026-04-21");

    vi.useRealTimers();
  });

  it("keeps inline labels visible for selected values", () => {
    render(
      <FilterBar
        search={{
          value: "api",
          onChange: vi.fn(),
          placeholder: "Search traces…",
        }}
        filters={[
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: { healthy: "include" },
            onChange: vi.fn(),
            options: [{ value: "healthy", label: "Healthy" }],
          },
        ]}
        timeRange={{
          from: "now-24h",
          to: "now",
          onApply: vi.fn(),
        }}
        dateRange={{
          from: "2026-04-21",
          to: "2026-04-21",
          onApply: vi.fn(),
        }}
      />,
    );

    expect(screen.getByText("Search")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("+1");
    expect(
      screen.getByRole("button", { name: /time range filter/i }),
    ).toHaveTextContent("now-24h");
    expect(
      screen.getByRole("button", { name: /time range filter/i }),
    ).not.toHaveTextContent("Time range");
    expect(
      screen.getByRole("button", { name: /date range filter/i }),
    ).toHaveTextContent("2026-04-21");
    expect(
      screen.getByRole("button", { name: /date range filter/i }),
    ).not.toHaveTextContent("Date range:");
  });

  it("autoSubmit=false forwards text edits immediately and renders an Apply button", () => {
    const onOwner = vi.fn();
    const onApply = vi.fn();

    render(
      <FilterBar
        autoSubmit={false}
        onApply={onApply}
        filters={[
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: onOwner,
          },
        ]}
      />,
    );

    fireEvent.change(screen.getByLabelText("Owner"), {
      target: { value: "platform" },
    });
    expect(onOwner).toHaveBeenCalledWith("platform");

    fireEvent.click(screen.getByRole("button", { name: /apply/i }));
    expect(onApply).toHaveBeenCalledTimes(1);
  });

  it("autoSubmit=false + isPending disables Apply with loading label", () => {
    render(
      <FilterBar
        autoSubmit={false}
        onApply={vi.fn()}
        isPending
        filters={[
          { key: "q", kind: "text", label: "Q", value: "", onChange: vi.fn() },
        ]}
      />,
    );

    const apply = screen.getByRole("button", { name: /loading/i });
    expect(apply).toBeDisabled();
  });

  it("renders enum and boolean filters", () => {
    const onStatus = vi.fn();
    const onActive = vi.fn();

    render(
      <FilterBar
        filters={[
          {
            key: "status",
            kind: "enum",
            label: "Status",
            value: "",
            options: [
              { value: "open", label: "Open" },
              { value: "closed", label: "Closed" },
            ],
            onChange: onStatus,
          },
          {
            key: "active",
            kind: "boolean",
            label: "Active",
            value: false,
            onChange: onActive,
          },
        ]}
      />,
    );

    const status = screen.getByLabelText("Status");
    fireEvent.focus(status);
    fireEvent.mouseDown(screen.getByRole("option", { name: "Closed" }));
    expect(onStatus).toHaveBeenCalledWith("closed");

    fireEvent.click(screen.getByLabelText("Active"));
    expect(onActive).toHaveBeenCalledWith(true);
  });

  it("cycles a tristate filter and counts only its set states as active", () => {
    const onIntercompany = vi.fn();
    const filter = (value: boolean | undefined) => ({
      key: "intercompany",
      kind: "tristate" as const,
      label: "Intercompany",
      value,
      onChange: onIntercompany,
    });

    const { rerender } = render(<FilterBar filters={[filter(undefined)]} />);

    const toggle = () => screen.getByRole("checkbox", { name: "Intercompany" });
    expect(toggle().getAttribute("aria-checked")).toBe("mixed");

    fireEvent.click(toggle());
    expect(onIntercompany).toHaveBeenLastCalledWith(true);

    rerender(<FilterBar filters={[filter(false)]} />);
    expect(toggle().getAttribute("aria-checked")).toBe("false");

    fireEvent.click(toggle());
    expect(onIntercompany).toHaveBeenLastCalledWith(undefined);
  });

  it("renders include-only multi-select filters", () => {
    const onGroupBy = vi.fn();

    render(
      <FilterBar
        filters={[
          {
            key: "groupBy",
            kind: "select-multi",
            label: "Group By",
            value: ["type"],
            options: [
              { value: "type", label: "Type" },
              { value: "health", label: "Health" },
            ],
            onChange: onGroupBy,
          },
        ]}
      />,
    );

    const trigger = screen.getByRole("button", { name: /group by filter/i });
    expect(trigger).toHaveTextContent("Type");

    fireEvent.click(trigger);
    fireEvent.click(screen.getByText("Health"));
    expect(onGroupBy).toHaveBeenCalledWith(["type", "health"]);
  });

  it("filters tri-state options by typing into the combobox input", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: {},
            options: Array.from({ length: 8 }, (_, index) => ({
              value: `status-${index}`,
              label: `Status ${index}`,
            })),
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Status" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "status 7" } });

    expect(screen.getByText("Status 7")).toBeInTheDocument();
    expect(screen.queryByText("Status 1")).not.toBeInTheDocument();
  });

  it("shows the placeholder and node-label text (not the raw value) for a multi filter", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "cost_center",
            kind: "multi",
            label: "Cost center",
            value: {},
            placeholder: "Any cost center",
            options: [
              {
                value: "ops",
                label: <span>Operations</span>,
                title: "Operations",
              },
              { value: "admin", label: <span>Admin</span>, title: "Admin" },
            ],
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Cost center" });
    expect(input).toHaveAttribute("placeholder", "Any cost center");

    // The dropdown lists the human-readable labels, not the underlying codes.
    fireEvent.focus(input);
    expect(
      screen.getByRole("option", { name: "Operations" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Admin" })).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: "ops" }),
    ).not.toBeInTheDocument();
  });

  it("renders lookup-backed single and multi filters as option-restricted comboboxes", () => {
    const onTeam = vi.fn();
    const onTags = vi.fn();

    render(
      <FilterBar
        autoSubmit={false}
        filters={[
          {
            key: "team",
            kind: "lookup",
            label: "Team",
            value: "",
            options: [
              { value: "team/platform", label: "Platform" },
              { value: "team/core", label: "Core" },
            ],
            onChange: onTeam,
          },
          {
            key: "tags",
            kind: "lookup-multi",
            label: "Tags",
            value: ["api"],
            options: [
              { value: "api", label: "API" },
              { value: "worker", label: "Worker" },
            ],
            onChange: onTags,
          },
        ]}
      />,
    );

    // Single lookup: selecting an option commits its value; freeform text is not committed.
    const team = screen.getByLabelText("Team");
    fireEvent.focus(team);
    fireEvent.change(team, { target: { value: "plat" } });
    fireEvent.mouseDown(screen.getByRole("option", { name: "Platform" }));
    expect(onTeam).toHaveBeenCalledWith("team/platform");

    // Multi lookup: toggling an option appends it to the existing selection.
    const tags = screen.getByLabelText("Tags");
    fireEvent.focus(tags);
    fireEvent.mouseDown(screen.getByRole("option", { name: "Worker" }));
    expect(onTags).toHaveBeenCalledWith(["api", "worker"]);
  });

  it("opens the native date picker affordance", () => {
    render(
      <FilterBar
        dateRange={{
          from: "",
          to: "",
          onApply: vi.fn(),
        }}
        timeRange={{
          from: "",
          to: "",
          onApply: vi.fn(),
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    expect(screen.getAllByLabelText(/pick time range/i)).toHaveLength(2);
    expect(
      screen.queryByLabelText(/time range from time/i),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /date range filter/i }));
    expect(screen.getAllByLabelText(/pick date range/i)).toHaveLength(2);
  });

  it("renders a nested-multi filter as a key→value submenu and round-trips selection", () => {
    vi.useFakeTimers();
    const onChange = vi.fn();

    render(
      <FilterBar
        filters={[
          {
            key: "tags",
            kind: "nested-multi",
            label: "Tags",
            value: {},
            onChange,
            groups: [
              {
                groupKey: "env",
                options: [
                  { value: "env=prod", label: "env=prod" },
                  { value: "env=staging", label: "env=staging" },
                ],
              },
              {
                groupKey: "tier",
                options: [
                  { value: "tier=edge", label: "tier=edge" },
                  { value: "tier=core", label: "tier=core" },
                ],
              },
            ],
          },
        ]}
      />,
    );

    // Outer panel shows keys, not raw tokens.
    fireEvent.click(screen.getByRole("button", { name: /tags filter/i }));
    const envGroup = screen.getByRole("button", { name: /^env$/ });
    const tierGroup = screen.getByRole("button", { name: /^tier$/ });
    expect(envGroup).toBeInTheDocument();
    expect(tierGroup).toBeInTheDocument();
    expect(screen.queryByText("env=prod")).not.toBeInTheDocument();

    // Hovering a key reveals its values in the second panel.
    fireEvent.mouseEnter(envGroup);
    expect(screen.getByRole("button", { name: /^prod$/ })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^staging$/ }),
    ).toBeInTheDocument();

    // Toggle the value's pill into include — this mirrors the flat multi
    // pathway exactly (same wire shape, same handler).
    fireEvent.click(screen.getByRole("button", { name: /^prod$/ }));
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(onChange).toHaveBeenCalledWith({ "env=prod": "include" });

    vi.useRealTimers();
  });

  it("moves only overflowing filters behind the filter menu and restores them when space returns", async () => {
    let width = 260;
    const measurement = mockFilterBarWidths({
      listWidth: () => width,
      itemWidths: {
        team: 100,
        owner: 100,
        service: 100,
        status: 100,
        region: 100,
      },
    });

    render(
      <FilterBar
        autoSubmit={false}
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "service",
            kind: "text",
            label: "Service",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: {},
            onChange: vi.fn(),
            options: [
              { value: "healthy", label: "Healthy" },
              { value: "degraded", label: "Degraded" },
            ],
          },
          {
            key: "region",
            kind: "text",
            label: "Region",
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    await screen.findByRole("button", { name: /^(more )?filters$/i });
    expect(
      screen.getByRole("button", { name: /^(more )?filters$/i }),
    ).not.toHaveTextContent(/\d/);
    expect(screen.getByLabelText("Team")).toBeInTheDocument();
    expect(screen.getByLabelText("Owner")).toBeInTheDocument();
    expect(screen.queryByLabelText("Service")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^(more )?filters$/i }));
    const dialog = screen.getByRole("dialog", { name: /overflow filters/i });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveClass("rounded-md", "shadow-lg");
    expect(
      within(dialog).queryByRole("button", { name: "Back" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Service")).toBeInTheDocument();
    expect(screen.getByLabelText("Region")).toBeInTheDocument();
    expect(screen.queryByLabelText("Overflow filter")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^close$/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^apply$/i }),
    ).toBeInTheDocument();
    expect(dialog.querySelectorAll("[data-overflow-filter-row]")).toHaveLength(
      3,
    );
    for (const row of Array.from(
      dialog.querySelectorAll("[data-overflow-filter-row]"),
    )) {
      expect(row).toHaveClass("md:h-12");
    }

    fireEvent.focus(within(dialog).getByRole("combobox", { name: "Status" }));
    // The option list is portaled to the document body, so it lives outside
    // the overflow dialog's DOM subtree — query the whole document.
    expect(screen.getByText("Healthy")).toBeInTheDocument();

    width = 700;
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });

    expect(
      screen.queryByRole("button", { name: /^(more )?filters$/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Service")).toBeInTheDocument();
    expect(screen.getByLabelText("Region")).toBeInTheDocument();

    measurement.mockRestore();
  });

  it("moves every filter behind the menu when search and range controls leave the list no width", async () => {
    // Tablet width with a sidebar: search plus the date/time buttons consume
    // the row, so the flex-1 list is laid out at 0px. That is "no room", not
    // "not laid out yet" — the row itself has width.
    const measurement = mockFilterBarWidths({
      listWidth: () => 0,
      rowWidth: 460,
      itemWidths: { team: 200, owner: 200 },
    });

    render(
      <FilterBar
        filters={[
          { key: "team", kind: "text", label: "Team", value: "", onChange: vi.fn() },
          { key: "owner", kind: "text", label: "Owner", value: "", onChange: vi.fn() },
        ]}
      />,
    );

    await screen.findByRole("button", { name: /^(more )?filters$/i });
    expect(screen.queryByLabelText("Team")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Owner")).not.toBeInTheDocument();

    measurement.mockRestore();
  });

  it("keeps explicitly secondary filters in the overflow menu when space is available", async () => {
    const measurement = mockFilterBarWidths({
      listWidth: () => 1_000,
      itemWidths: { team: 100, owner: 100, service: 100 },
    });

    render(
      <FilterBar
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "service",
            kind: "text",
            label: "Service",
            value: "",
            onChange: vi.fn(),
            placement: "overflow",
          },
        ]}
      />,
    );

    expect(screen.getByLabelText("Team")).toBeInTheDocument();
    expect(screen.getByLabelText("Owner")).toBeInTheDocument();
    expect(screen.queryByLabelText("Service")).not.toBeInTheDocument();

    fireEvent.click(
      await screen.findByRole("button", { name: /^(more )?filters$/i }),
    );
    expect(
      within(
        screen.getByRole("dialog", { name: /overflow filters/i }),
      ).getByLabelText("Service"),
    ).toBeInTheDocument();

    measurement.mockRestore();
  });

  it("leaves the row to search when every filter moved into the overflow panel", async () => {
    const media = mockMatchMedia(PHONE_WIDTH);
    const { container } = render(
      <FilterBar
        search={{ value: "", onChange: vi.fn(), placeholder: "Title" }}
        filters={[{ key: "team", kind: "text", label: "Team", value: "", onChange: vi.fn() }]}
      />,
    );

    await screen.findByRole("button", { name: /^(more )?filters$/i });
    expect(container.querySelector("[data-filter-bar-list]")).not.toHaveClass("flex-1");

    media.mockRestore();
  });

  it("moves all filters into the overflow panel on mobile widths", async () => {
    const media = mockMatchMedia(PHONE_WIDTH);

    render(
      <FilterBar
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(
      await screen.findByRole("button", { name: /^(more )?filters$/i }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Team")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^(more )?filters$/i }));
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    expect(dialog).toHaveClass(
      "max-sm:!h-dvh",
      "max-sm:!rounded-none",
      "max-sm:shadow-none",
    );
    expect(
      within(dialog).getByRole("button", { name: "Back" }),
    ).toBeInTheDocument();
    expect(
      dialog.querySelector('[data-slot="modal-body"]'),
    ).toBeInTheDocument();
    expect(
      dialog.querySelector('[data-slot="modal-footer"]'),
    ).toBeInTheDocument();
    expect(dialog.querySelectorAll("[data-overflow-filter-row]")).toHaveLength(
      2,
    );
    expect(within(dialog).getByLabelText("Team")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Owner")).toBeInTheDocument();
    const teamRow = dialog.querySelector('[data-overflow-filter-row="team"]');
    expect(teamRow).not.toBeNull();
    const [label, , control, clear] = Array.from(teamRow!.children);
    expect(label).toHaveClass("col-span-2", "md:col-span-1");
    expect(control).not.toHaveClass("col-span-2");
    expect(clear).toHaveClass("self-center");

    media.mockRestore();
  });

  it("collapses wrap-mode filters into the overflow panel on mobile widths", async () => {
    const media = mockMatchMedia(PHONE_WIDTH);

    render(
      <FilterBar
        overflowMode="wrap"
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    const trigger = await screen.findByRole("button", { name: "Filters" });
    // The only way into filtering on a phone, so it says what it is.
    expect(trigger).toHaveTextContent("Filters");
    expect(screen.queryByLabelText("Team")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Owner")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    expect(within(dialog).getByLabelText("Team")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Owner")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("button", { name: "Clear Team" }),
    ).toHaveClass("h-10", "w-10");
    expect(within(dialog).getByRole("button", { name: "Apply" })).toHaveClass(
      "h-10",
    );

    media.mockRestore();
  });

  it("keeps wrap-mode filters inline between the sheet and md breakpoints", () => {
    const media = mockMatchMedia(TABLET_WIDTH);

    render(
      <FilterBar
        overflowMode="wrap"
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /^(more )?filters$/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Team")).toBeInTheDocument();
    expect(screen.getByLabelText("Owner")).toBeInTheDocument();

    media.mockRestore();
  });

  it("keeps wrap-mode filters inline above mobile widths", () => {
    const media = mockMatchMedia(DESKTOP_WIDTH);

    render(
      <FilterBar
        overflowMode="wrap"
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /^(more )?filters$/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Team")).toBeInTheDocument();
    expect(screen.getByLabelText("Owner")).toBeInTheDocument();

    media.mockRestore();
  });

  it("keeps the bar on one row on phone widths", async () => {
    const media = mockMatchMedia(PHONE_WIDTH);

    const { container } = render(
      <FilterBar
        search={{ value: "", onChange: vi.fn(), placeholder: "Search rows…" }}
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
        ]}
        dateRange={{ from: "", to: "", onApply: vi.fn() }}
        trailing={<button type="button">Extra</button>}
      />,
    );

    await screen.findByRole("button", { name: "Filters" });
    expect(container.querySelector('[data-slot="filter-bar"]')).toHaveClass(
      "max-sm:flex-nowrap",
    );
    const searchField = screen
      .getByRole("searchbox", { name: /search rows/i })
      .closest("label")!.parentElement!;
    expect(searchField).toHaveClass("flex-1", "md:flex-[1_1_14rem]");
    expect(searchField).not.toHaveClass("flex-[1_1_14rem]");
    const trailingGroup = screen.getByRole("button", {
      name: "Extra",
    }).parentElement!;
    expect(trailingGroup).toHaveClass("max-md:flex-nowrap", "md:shrink-0");
    expect(trailingGroup).not.toHaveClass("shrink-0");

    media.mockRestore();
  });

  it("shows the range control as an icon-only button on phone widths", () => {
    const media = mockMatchMedia(PHONE_WIDTH);

    render(
      <FilterBar
        dateRange={{ from: "now-45d", to: "now", onApply: vi.fn() }}
      />,
    );

    const trigger = screen.getByRole("button", {
      name: /^date range filter: .*now-45d/i,
    });
    expect(trigger).toHaveTextContent("");
    expect(trigger).toHaveClass("w-8");
    fireEvent.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Date range" }),
    ).toBeInTheDocument();

    media.mockRestore();
  });

  it("keeps the range label visible above mobile widths", () => {
    const media = mockMatchMedia(DESKTOP_WIDTH);

    render(
      <FilterBar
        dateRange={{ from: "now-45d", to: "now", onApply: vi.fn() }}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Date range filter" });
    expect(trigger).toHaveTextContent("now-45d");
    expect(trigger).toHaveClass("w-fit");

    media.mockRestore();
  });

  it("counts only active hidden filters in the overflow trigger badge", async () => {
    const measurement = mockFilterBarWidths({
      listWidth: () => 220,
      itemWidths: {
        team: 100,
        owner: 100,
        service: 100,
        status: 100,
      },
    });

    const { rerender } = render(
      <FilterBar
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "platform",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "data",
            onChange: vi.fn(),
          },
          {
            key: "service",
            kind: "text",
            label: "Service",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: {},
            onChange: vi.fn(),
            options: [
              { value: "healthy", label: "Healthy" },
              { value: "degraded", label: "Degraded" },
            ],
          },
        ]}
      />,
    );

    expect(
      await screen.findByRole("button", { name: /^(more )?filters$/i }),
    ).toHaveTextContent("1");
    expect(
      screen.getByRole("button", { name: /^(more )?filters$/i }),
    ).not.toHaveTextContent("1/3");
    expect(
      screen.getByRole("button", { name: /^(more )?filters$/i }),
    ).not.toHaveTextContent("3");

    rerender(
      <FilterBar
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "platform",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "data",
            onChange: vi.fn(),
          },
          {
            key: "service",
            kind: "text",
            label: "Service",
            value: "api",
            onChange: vi.fn(),
          },
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: { degraded: "exclude" },
            onChange: vi.fn(),
            options: [
              { value: "healthy", label: "Healthy" },
              { value: "degraded", label: "Degraded" },
            ],
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("button", { name: /^(more )?filters$/i }),
    ).toHaveTextContent("3");

    measurement.mockRestore();
  });

  it("keeps all filters inline when the measured row has enough space", () => {
    const measurement = mockFilterBarWidths({
      listWidth: () => 500,
      itemWidths: {
        team: 100,
        owner: 100,
        service: 100,
        region: 100,
      },
    });

    render(
      <FilterBar
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "service",
            kind: "text",
            label: "Service",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "region",
            kind: "text",
            label: "Region",
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /^(more )?filters$/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Team")).toBeInTheDocument();
    expect(screen.getByLabelText("Owner")).toBeInTheDocument();
    expect(screen.getByLabelText("Service")).toBeInTheDocument();
    expect(screen.getByLabelText("Region")).toBeInTheDocument();

    measurement.mockRestore();
  });

  it("applies edits from overflowed filters using the bar autoSubmit mode", async () => {
    const onService = vi.fn();
    const onApply = vi.fn();
    const measurement = mockFilterBarWidths({
      listWidth: () => 220,
      itemWidths: {
        team: 100,
        owner: 100,
        service: 100,
      },
    });

    render(
      <FilterBar
        autoSubmit={false}
        onApply={onApply}
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "service",
            kind: "text",
            label: "Service",
            value: "",
            onChange: onService,
          },
        ]}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /^(more )?filters$/i }),
    );
    fireEvent.change(screen.getByLabelText("Service"), {
      target: { value: "api" },
    });
    expect(onService).not.toHaveBeenCalled();
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: /overflow filters/i }),
      ).getByRole("button", {
        name: /^apply$/i,
      }),
    );

    expect(onService).toHaveBeenCalledWith("api");
    expect(onApply).toHaveBeenCalledTimes(1);
    measurement.mockRestore();
  });

  it("cancels staged overflow edits when the popover is closed", async () => {
    const onService = vi.fn();
    const measurement = mockFilterBarWidths({
      listWidth: () => 220,
      itemWidths: {
        team: 100,
        owner: 100,
        service: 100,
      },
    });

    render(
      <FilterBar
        autoSubmit={false}
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "service",
            kind: "text",
            label: "Service",
            value: "",
            onChange: onService,
          },
        ]}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /^(more )?filters$/i }),
    );
    fireEvent.change(screen.getByLabelText("Service"), {
      target: { value: "api" },
    });
    fireEvent.click(
      within(
        screen.getByRole("dialog", { name: /overflow filters/i }),
      ).getByRole("button", {
        name: /^close$/i,
      }),
    );

    expect(onService).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /^(more )?filters$/i }));
    expect(screen.getByLabelText("Service")).toHaveValue("");

    measurement.mockRestore();
  });

  it("keeps overflow drafts on value refresh and resets them when the filter keys change", async () => {
    const textFilter = (label: string, value: string): FilterBarFilter => ({
      key: label,
      kind: "text",
      placement: "overflow",
      label,
      value,
      onChange: vi.fn(),
    });
    const { rerender } = render(<FilterBar filters={[textFilter("Team", "Platform")]} />);
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(await screen.findByRole("dialog", { name: "Overflow filters" }))
      .toBeInstanceOf(HTMLDialogElement);
    fireEvent.change(screen.getByLabelText("Team"), { target: { value: "Draft" } });
    rerender(<FilterBar filters={[textFilter("Team", "Infrastructure")]} />);
    expect(screen.getByLabelText("Team")).toHaveValue("Draft");
    rerender(<FilterBar filters={[textFilter("Team", "Infrastructure"), textFilter("Owner", "Ada")]} />);
    expect(screen.getByLabelText("Team")).toHaveValue("Infrastructure");
    expect(screen.getByLabelText("Owner")).toHaveValue("Ada");
  });

  it.each([
    { live: true, clicksToUnset: 2 },
    { live: false, clicksToUnset: 1 },
  ])(
    "keeps a tri-state staged as unset after cycling from $live in the overflow dialog",
    async ({ live, clicksToUnset }) => {
      const onIntercompany = vi.fn();
      const measurement = mockFilterBarWidths({
        listWidth: () => 220,
        itemWidths: { team: 100, owner: 100, intercompany: 100 },
      });

      render(
        <FilterBar
          autoSubmit={false}
          filters={[
            {
              key: "team",
              kind: "text",
              label: "Team",
              value: "",
              onChange: vi.fn(),
            },
            {
              key: "owner",
              kind: "text",
              label: "Owner",
              value: "",
              onChange: vi.fn(),
            },
            {
              key: "intercompany",
              kind: "tristate",
              label: "Intercompany",
              value: live,
              onChange: onIntercompany,
            },
          ]}
        />,
      );

      fireEvent.click(
        await screen.findByRole("button", { name: /^(more )?filters$/i }),
      );
      const dialog = screen.getByRole("dialog", { name: /overflow filters/i });
      const toggle = () =>
        within(dialog).getByRole("checkbox", { name: "Intercompany" });
      expect(toggle().getAttribute("aria-checked")).toBe(String(live));

      for (let click = 0; click < clicksToUnset; click += 1)
        fireEvent.click(toggle());

      // The staged `undefined` must survive the staged-value lookup rather than
      // falling back to the still-live true/false.
      expect(toggle().getAttribute("aria-checked")).toBe("mixed");
      expect(onIntercompany).not.toHaveBeenCalled();

      fireEvent.click(within(dialog).getByRole("button", { name: /^apply$/i }));
      expect(onIntercompany).toHaveBeenCalledWith(undefined);
      measurement.mockRestore();
    },
  );

  it("activates the overflow tri-state toggle when its label is clicked", async () => {
    const onIntercompany = vi.fn();
    const measurement = mockFilterBarWidths({
      listWidth: () => 220,
      itemWidths: { team: 100, owner: 100, intercompany: 100 },
    });

    render(
      <FilterBar
        autoSubmit={false}
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "intercompany",
            kind: "tristate",
            label: "Intercompany",
            value: undefined,
            onChange: onIntercompany,
          },
        ]}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /^(more )?filters$/i }),
    );
    const dialog = screen.getByRole("dialog", { name: /overflow filters/i });
    const toggle = () =>
      within(dialog).getByRole("checkbox", { name: "Intercompany" });
    expect(toggle().id).not.toBe("");

    const labelText = within(dialog).getByText("Intercompany");
    expect(labelText.closest("label")).toHaveAttribute("for", toggle().id);

    fireEvent.click(labelText);
    expect(toggle().getAttribute("aria-checked")).toBe("true");
    measurement.mockRestore();
  });

  it("keeps wrap mode available for legacy multi-row layouts", () => {
    const filters: FilterBarFilter[] = [
      {
        key: "team",
        kind: "text",
        label: "Team",
        value: "",
        onChange: vi.fn(),
      },
      {
        key: "owner",
        kind: "text",
        label: "Owner",
        value: "",
        onChange: vi.fn(),
      },
    ];

    render(<FilterBar overflowMode="wrap" filters={filters} />);

    expect(
      screen.queryByRole("button", { name: /^(more )?filters$/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Team")).toBeInTheDocument();
    expect(screen.getByLabelText("Owner")).toBeInTheDocument();
  });

  // The default pins the row to one line above md. `wrap` has to remove that
  // breakpoint rather than add a plain flex-wrap beside it: the two are
  // different variant groups, so twMerge keeps both and md:flex-nowrap still
  // wins — leaving a crowded bar overflowing the viewport on exactly the
  // desktop widths the caller opted out for.
  it("drops the no-wrap breakpoint in wrap mode", () => {
    const filters: FilterBarFilter[] = [
      {
        key: "team",
        kind: "text",
        label: "Team",
        value: "",
        onChange: vi.fn(),
      },
    ];

    const { container, rerender } = render(<FilterBar filters={filters} />);
    const row = () => container.querySelector("[data-slot='filter-bar']")!;
    expect(row().className).toContain("md:flex-nowrap");

    rerender(<FilterBar overflowMode="wrap" filters={filters} />);
    expect(row().className).toContain("flex-wrap");
    expect(row().className).not.toContain("md:flex-nowrap");
  });

  it("renders an 'and N more' hint for a truncated multi filter", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "plan",
            kind: "multi",
            label: "Plan",
            value: {},
            options: Array.from({ length: 3 }, (_, i) => ({
              value: `plan-${i}`,
              label: `Plan ${i}`,
            })),
            truncated: true,
            total: 250,
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    fireEvent.focus(screen.getByRole("combobox", { name: "Plan" }));
    // 250 total - 3 head = 247 more.
    expect(screen.getByText(/and 247 more/i)).toBeInTheDocument();
  });

  it("renders an 'and N more' hint for a truncated lookup-multi filter", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "rule",
            kind: "lookup-multi",
            label: "Rule",
            value: [],
            options: [
              { value: "tax-current", label: "Current tax" },
              { value: "tax-deferred", label: "Deferred tax" },
            ],
            truncated: true,
            total: 74,
            onSearch: vi.fn(),
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    fireEvent.focus(screen.getByRole("combobox", { name: "Rule" }));
    expect(
      screen.getByText(/and 72 more — type to search all/i),
    ).toBeInTheDocument();
  });

  it("replaces the head with onSearch matches and hides non-selected head items", async () => {
    vi.useFakeTimers();
    // onSearch returns a value (plan-0225) that is NOT in the head set.
    const onSearch = vi
      .fn()
      .mockResolvedValue([{ value: "plan-0225", label: "Plan 0225" }]);

    render(
      <FilterBar
        filters={[
          {
            key: "plan",
            kind: "multi",
            label: "Plan",
            value: {},
            options: [{ value: "plan-0000", label: "Plan 0000" }],
            truncated: true,
            total: 250,
            onSearch,
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Plan" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "plan-0225" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(onSearch).toHaveBeenCalledWith("plan-0225");
    expect(screen.getByText("Plan 0225")).toBeInTheDocument();
    // The unselected head item is replaced by the matches while searching.
    expect(screen.queryByText("Plan 0000")).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it("keeps an already-toggled head item visible during an onSearch query", async () => {
    vi.useFakeTimers();
    const onSearch = vi
      .fn()
      .mockResolvedValue([{ value: "plan-0225", label: "Plan 0225" }]);

    render(
      <FilterBar
        filters={[
          {
            key: "plan",
            kind: "multi",
            label: "Plan",
            // plan-0000 is already included; plan-0001 is untouched.
            value: { "plan-0000": "include" },
            options: [
              { value: "plan-0000", label: "Plan 0000" },
              { value: "plan-0001", label: "Plan 0001" },
            ],
            truncated: true,
            total: 250,
            onSearch,
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Plan" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "plan-0225" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    // The match shows; the already-included head item stays; the untouched head
    // item is hidden.
    expect(screen.getByText("Plan 0225")).toBeInTheDocument();
    expect(screen.getByText("Plan 0000")).toBeInTheDocument();
    expect(screen.queryByText("Plan 0001")).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it("commits a selected onSearch match while the option query remains active", async () => {
    vi.useFakeTimers();
    const onSearch = vi
      .fn()
      .mockResolvedValue([{ value: "plan-0225", label: "Plan 0225" }]);
    const onChange = vi.fn();

    render(
      <FilterBar
        filters={[
          {
            key: "plan",
            kind: "multi",
            label: "Plan",
            value: {},
            options: [{ value: "plan-0000", label: "Plan 0000" }],
            truncated: true,
            total: 250,
            onSearch,
            onChange,
          },
        ]}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Plan" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "plan-0225" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    const match = screen.getByRole("option", { name: "Plan 0225" });
    fireEvent.mouseDown(match);
    fireEvent.click(match);
    expect(
      screen.getByRole("option", { name: "Plan 0225, included" }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(onChange).toHaveBeenCalledWith({ "plan-0225": "include" });
    expect(input).toHaveValue("plan-0225");
    vi.useRealTimers();
  });

  it("renders multi-filter option icons and descriptions", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: {},
            options: [
              {
                value: "01",
                label: "Active",
                description: "01",
                selectedLabel: "Active (01)",
                icon: <span data-testid="active-status-dot" />,
              },
            ],
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    fireEvent.focus(screen.getByRole("combobox", { name: "Status" }));

    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByTestId("active-status-dot")).toBeInTheDocument();
  });

  it("does not call onSearch for an empty query and filters the head client-side", () => {
    const onSearch = vi.fn();
    render(
      <FilterBar
        filters={[
          {
            key: "plan",
            kind: "multi",
            label: "Plan",
            value: {},
            options: Array.from({ length: 8 }, (_, i) => ({
              value: `plan-${i}`,
              label: `Plan ${i}`,
            })),
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Plan" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "Plan 7" } });

    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByText("Plan 7")).toBeInTheDocument();
    expect(screen.queryByText("Plan 1")).not.toBeInTheDocument();
  });

  it("keeps a pending multi-filter selection when the parent rebuilds an equivalent value", () => {
    vi.useFakeTimers();
    const onPlan = vi.fn();

    function Fixture({ nonce }: { nonce: number }) {
      const filters: FilterBarFilter[] = [
        {
          key: "plan",
          kind: "multi",
          label: "Plan",
          value: {},
          options: [{ value: "plan-0000", label: "Plan 0000" }],
          onChange: onPlan,
        },
      ];
      return (
        <div data-nonce={nonce}>
          <FilterBar filters={filters} />
        </div>
      );
    }

    const { rerender } = render(<Fixture nonce={0} />);

    fireEvent.focus(screen.getByRole("combobox", { name: "Plan" }));
    const includeRegion = document.querySelector(
      '[data-filter-option="plan-0000"] [data-tristate-region="include"]',
    );
    expect(includeRegion).toBeInstanceOf(HTMLElement);
    fireEvent.click(includeRegion as HTMLElement);

    expect(
      screen.getByRole("option", { name: "Plan 0000, included" }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(250);
    });

    rerender(<Fixture nonce={1} />);

    expect(
      screen.getByRole("option", { name: "Plan 0000, included" }),
    ).toBeInTheDocument();
    expect(onPlan).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(250);
    });

    expect(onPlan).toHaveBeenCalledWith({ "plan-0000": "include" });
    vi.useRealTimers();
  });

  it("stages multi-filter toggles in the overflow dialog until Apply", async () => {
    const onStatus = vi.fn();
    const onApply = vi.fn();
    const measurement = mockFilterBarWidths({
      listWidth: () => 220,
      itemWidths: {
        team: 100,
        owner: 100,
        status: 100,
      },
    });

    render(
      <FilterBar
        autoSubmit={false}
        onApply={onApply}
        filters={[
          {
            key: "team",
            kind: "text",
            label: "Team",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            value: "",
            onChange: vi.fn(),
          },
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: {},
            onChange: onStatus,
            options: [
              { value: "healthy", label: "Healthy" },
              { value: "degraded", label: "Degraded" },
            ],
          },
        ]}
      />,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /^(more )?filters$/i }),
    );
    const dialog = screen.getByRole("dialog", { name: /overflow filters/i });
    fireEvent.focus(within(dialog).getByRole("combobox", { name: "Status" }));

    // Toggling an option in the portaled listbox stages the edit without
    // dismissing the dialog or committing upstream.
    const option = screen.getByRole("option", { name: "Healthy" });
    fireEvent.mouseDown(option);
    fireEvent.click(option);
    expect(
      screen.getByRole("dialog", { name: /overflow filters/i }),
    ).toBeInTheDocument();
    expect(onStatus).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: /^apply$/i }));
    expect(onStatus).toHaveBeenCalledWith({ healthy: "include" });
    expect(onApply).toHaveBeenCalledTimes(1);
    measurement.mockRestore();
  });

  it("renders the multi combobox input at the bar's fixed sm size", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: {},
            onChange: vi.fn(),
            options: [{ value: "healthy", label: "Healthy" }],
          },
        ]}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Status" });
    expect(input.className).toContain("h-8");
    expect(input.className).toContain("text-xs");
  });
});

describe("FilterBar label icons", () => {
  it("renders a text filter's icon node before its label", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "owner",
            kind: "text",
            label: "Owner",
            icon: <span data-testid="owner-icon">@</span>,
            value: "",
            onChange: vi.fn(),
          },
        ]}
      />,
    );
    expect(screen.getByTestId("owner-icon")).toBeInTheDocument();
  });

  it("renders a number filter's icon in the trigger button", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "restarts",
            kind: "number",
            label: "Restarts",
            icon: <span data-testid="restarts-icon">#</span>,
            value: { min: "", max: "" },
            domainMin: 0,
            domainMax: 6,
            onChange: vi.fn(),
          },
        ]}
      />,
    );
    const trigger = screen.getByRole("button", { name: /restarts filter/i });
    expect(within(trigger).getByTestId("restarts-icon")).toBeInTheDocument();
  });

  it("shows a lookup combobox's icon instead of its text label, keeping the aria-label", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "product",
            kind: "lookup",
            label: "Product",
            icon: <span data-testid="product-icon">P</span>,
            value: "",
            options: [{ value: "p1", label: "Plan One" }],
            onChange: vi.fn(),
          },
        ]}
      />,
    );
    // The combobox keeps its text accessible name even though the visible inline
    // label is the icon node, not the "Product" text.
    const input = screen.getByLabelText("Product");
    expect(input).toHaveAttribute("role", "combobox");
    expect(screen.getByTestId("product-icon")).toBeInTheDocument();
    // No visible "Product" text label inside the combobox control.
    const control = input.closest("[data-jsf-control]");
    expect(control?.textContent).not.toContain("Product");
  });

  it("shows a multi filter's icon instead of its text label, keeping the aria-label", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "status",
            kind: "multi",
            label: "Status",
            icon: <span data-testid="status-icon">S</span>,
            value: {},
            options: [{ value: "healthy", label: "Healthy" }],
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    const input = screen.getByLabelText("Status");
    expect(input).toHaveAttribute("role", "combobox");
    expect(screen.getByTestId("status-icon")).toBeInTheDocument();
    const control = input.closest("[data-jsf-control]");
    expect(control?.textContent).not.toContain("Status");
  });
});

describe("FilterBar date lookup rendering", () => {
  it("shows the human-readable absolute+relative date as the field title", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "since",
            kind: "lookup",
            label: "Since",
            inputType: "date",
            value: "2026-04-15T12:00:00Z",
            options: [],
            onChange: vi.fn(),
          },
        ]}
      />,
    );
    const title = screen
      .getByLabelText("Since")
      .closest("label")
      ?.getAttribute("title");
    expect(title).toMatch(/2026/);
    expect(title).toMatch(/\(.+\)$/);
  });
});

// A filter's options arrive separately from the control that shows them, and a
// control built from the spec exists before its first option does. Each of these
// must still read back the current selection with nothing loaded, or the caller
// is forced back into deferring the control until its options land — which is
// what used to turn the whole bar into plain text inputs.
describe("FilterBar controls with no options loaded", () => {
  it("shows a workload's current selection before any workload loads", async () => {
    render(
      <FilterBar
        filters={[
          {
            key: "workload",
            kind: "workload",
            label: "Workload",
            value: "payments/Deployment/api",
            kinds: ["pod", "deployment", "statefulset", "daemonset"],
            // How parametersToFormConfig builds this filter: a server-scoped
            // workload that resolves to one answer states it rather than
            // offering a list of one.
            collapseSingleOption: true,
            loadWorkloads: async () => ({}),
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    // The picker pins an unmatched current value as its own first option, so
    // the chip reads back the selection instead of looking empty or invalid.
    // Until the workloads load it can only show the key it was given; the
    // display name replaces it once the option it belongs to arrives.
    expect(await screen.findByLabelText("Workload")).toHaveValue(
      "payments/Deployment/api",
    );
    expect(screen.queryByRole("textbox", { name: "Workload" })).toBeNull();
  });

  it("keeps a multi filter's selection summary with an empty option list", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "status",
            kind: "multi",
            label: "Status",
            value: { healthy: "include", degraded: "exclude" },
            options: [],
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(screen.getByLabelText("Status")).toHaveValue("+1 -1");
  });

  it("keeps a nested-multi filter's selection summary with empty groups", () => {
    render(
      <FilterBar
        filters={[
          {
            key: "labels",
            kind: "nested-multi",
            label: "Labels",
            value: { "app=api": "include" },
            groups: [],
            onChange: vi.fn(),
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("button", { name: /labels filter/i }),
    ).toHaveTextContent("+1");
  });
});

it("brings the filters back inline once a bar too narrow for any of them grows", () => {
  let room = 0;
  const original = HTMLElement.prototype.getBoundingClientRect;
  const measurement = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.dataset.slot === "filter-bar") return rect(1_200);
    if (this.dataset.filterBarItem) return rect(120);
    if (this.hasAttribute("data-filter-bar-list")) return rect(this.childElementCount > 0 ? room : 0);
    if (/^(More )?filters$/i.test(this.getAttribute("aria-label") ?? "")) return rect(44);
    if (this.classList.contains("ml-auto")) return { ...rect(80), left: 44 + 8 + room };
    return original.call(this);
  });
  const text = (key: string): FilterBarFilter => ({ key, kind: "text", label: key, value: "", onChange: () => undefined });
  const { container } = render(<FilterBar filters={[text("host"), text("path")]} trailing={<span>end</span>} />);
  const inline = () => container.querySelectorAll("[data-filter-bar-item]").length;
  try {
    expect(inline()).toBe(0);
    room = 600;
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect(inline()).toBe(2);
  } finally {
    measurement.mockRestore();
  }
});

describe("a grouped menu whose options load on demand", () => {
  const onOpen = vi.fn();
  const group = (groupKey: string) => ({ groupKey, options: [{ value: `${groupKey}=1`, label: `${groupKey} value` }], onOpen: () => onOpen(groupKey) });
  const filter: FilterBarFilter = { key: "attributes", kind: "nested-multi", label: "Attributes", value: {}, groups: [group("env"), group("host")], onChange: () => undefined };
  const name = (text: string) => screen.getByRole("button", { name: text });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 250));
  beforeEach(() => onOpen.mockClear());

  it("opens a group on a click, and on nothing less", async () => {
    render(<FilterBar filters={[filter]} />);
    fireEvent.click(name("Attributes filter"));
    fireEvent.mouseEnter(name("env"));
    fireEvent.focus(name("env"));
    await act(settle);
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.queryByText("env value")).not.toBeInTheDocument();

    fireEvent.click(name("env"));
    await act(settle);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith("env");
    expect(name("env")).toHaveAttribute("aria-expanded", "true");

    fireEvent.mouseEnter(name("host"));
    await act(settle);
    expect(screen.getByText("env value")).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledOnce();

    fireEvent.keyDown(name("host"), { key: "ArrowRight" });
    expect(screen.getByText("host value")).toBeInTheDocument();
  });

  it("opens none by itself where the menu is a panel", async () => {
    render(<FilterBarFilterPanel filter={filter} />);
    await act(settle);
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.queryByText("env value")).not.toBeInTheDocument();
  });
});
