import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Icon } from "../data/Icon";
import { UiPulse } from "../icons";
import { FilterBar, type FilterBarFilter } from "./FilterBar";

const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
];

const OWNER_HELP = "Team that owns the resource";

const inMenu = () => within(screen.getByRole("dialog", { name: "Filter menu" }));

function MenuHarness({
  initialOwner = "",
  initialStatus = "",
  onOwner,
  onApply,
}: {
  initialOwner?: string;
  initialStatus?: string;
  onOwner?: (value: string) => void;
  onApply?: () => void;
}) {
  const [owner, setOwner] = useState(initialOwner);
  const [status, setStatus] = useState(initialStatus);
  const filters: FilterBarFilter[] = [
    {
      key: "owner",
      kind: "text",
      label: "Owner",
      description: OWNER_HELP,
      value: owner,
      onChange: (next) => {
        setOwner(next);
        onOwner?.(next);
      },
    },
    {
      key: "status",
      kind: "enum",
      label: "Status",
      value: status,
      options: STATUS_OPTIONS,
      onChange: setStatus,
    },
  ];
  return <FilterBar variant="menu" autoSubmit={false} filters={filters} {...(onApply ? { onApply } : {})} />;
}

describe("FilterBar variant=menu", () => {
  it("collapses every filter into one Filter dropdown instead of inline controls", () => {
    render(<MenuHarness />);

    expect(screen.getByRole("button", { name: "Filter" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Owner" })).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Filter menu" })).toBeNull();
  });

  it("lists the filters on the left and shows the first one's editor on the right", () => {
    render(<MenuHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    const tabs = within(screen.getByRole("tablist", { name: "Filters" })).getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["Owner", "Status"]);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("tabpanel")).getByRole("textbox", { name: "Owner" })).toBeInTheDocument();
  });

  it("titles the editor once, with the description as help text instead of a repeated in-field label", () => {
    render(<MenuHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getAllByText("Owner")).toHaveLength(1);
    expect(within(panel).getByText(OWNER_HELP)).toBeInTheDocument();
    expect(within(panel).getByRole("textbox", { name: "Owner" })).toBeInTheDocument();
  });

  it("opens the picked filter's editor in the right column", () => {
    render(<MenuHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    fireEvent.click(screen.getByRole("tab", { name: "Status" }));
    expect(screen.getByRole("tab", { name: "Status" })).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByRole("textbox", { name: "Owner" })).toBeNull();
  });

  describe("Apply", () => {
    const TYPED_OWNER = "ana";

    function typeOwner(onOwner: (value: string) => void, onApply?: () => void) {
      render(<MenuHarness onOwner={onOwner} {...(onApply ? { onApply } : {})} />);
      fireEvent.click(screen.getByRole("button", { name: "Filter" }));
      fireEvent.change(screen.getByRole("textbox", { name: "Owner" }), { target: { value: TYPED_OWNER } });
    }

    it("holds an edit back until Apply is pressed", () => {
      const onOwner = vi.fn();
      typeOwner(onOwner);

      expect(screen.getByRole("textbox", { name: "Owner" })).toHaveValue(TYPED_OWNER);
      expect(onOwner).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Filter" })).not.toHaveTextContent("1");
    });

    it("commits the staged values, notifies onApply and closes the menu", () => {
      const onOwner = vi.fn();
      const onApply = vi.fn();
      typeOwner(onOwner, onApply);

      fireEvent.click(inMenu().getByRole("button", { name: "Apply" }));

      expect(onOwner).toHaveBeenCalledExactlyOnceWith(TYPED_OWNER);
      expect(onApply).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("dialog", { name: "Filter menu" })).toBeNull();
      expect(screen.getByRole("button", { name: "Filter" })).toHaveTextContent("1");
    });

    it("discards the staged edit when the menu is closed without applying", () => {
      const onOwner = vi.fn();
      typeOwner(onOwner);

      fireEvent.click(inMenu().getByRole("button", { name: "Close" }));
      fireEvent.click(screen.getByRole("button", { name: "Filter" }));

      expect(onOwner).not.toHaveBeenCalled();
      expect(screen.getByRole("textbox", { name: "Owner" })).toHaveValue("");
    });

    it("does not re-send filters whose value did not change", () => {
      const onOwner = vi.fn();
      render(<MenuHarness initialOwner="kept" onOwner={onOwner} />);
      fireEvent.click(screen.getByRole("button", { name: "Filter" }));

      fireEvent.click(inMenu().getByRole("button", { name: "Apply" }));

      expect(onOwner).not.toHaveBeenCalled();
    });
  });

  it("counts active filters on the trigger, marks them in the list and starts on the first active one", () => {
    render(<MenuHarness initialStatus="open" />);

    expect(screen.getByRole("button", { name: "Filter" })).toHaveTextContent("1");
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    expect(screen.getByRole("tab", { name: /Status/ })).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("tab", { name: /Status/ })).getByLabelText("Active")).toBeInTheDocument();
    expect(within(screen.getByRole("tab", { name: /Owner/ })).queryByLabelText("Active")).toBeNull();
  });

  it("clears the picked filter from the right column once applied", () => {
    const onOwner = vi.fn();
    render(<MenuHarness initialOwner="ana" onOwner={onOwner} />);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    fireEvent.click(screen.getByRole("button", { name: "Clear Owner" }));
    expect(screen.getByRole("button", { name: "Clear Owner" })).toBeDisabled();
    expect(onOwner).not.toHaveBeenCalled();

    fireEvent.click(inMenu().getByRole("button", { name: "Apply" }));
    expect(onOwner).toHaveBeenLastCalledWith("");
  });

  it("moves between filters with the arrow keys", () => {
    render(<MenuHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));

    fireEvent.keyDown(screen.getByRole("tab", { name: "Owner" }), { key: "ArrowDown" });
    expect(screen.getByRole("tab", { name: "Status" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(screen.getByRole("tab", { name: "Status" }), { key: "ArrowUp" });
    expect(screen.getByRole("tab", { name: "Owner" })).toHaveAttribute("aria-selected", "true");
  });

  describe("richer filter kinds", () => {
    const ICON_ID = "owner-icon";
    const SEARCH_QUERY = "pay";
    const PICKED_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

    function renderRich(overrides: { onSearch?: (query: string) => void; onDependency?: (v: string) => void } = {}) {
      const filters: FilterBarFilter[] = [
        {
          key: "owner",
          kind: "text",
          label: "Owner",
          icon: <span data-testid={ICON_ID} />,
          value: "",
          onChange: vi.fn(),
        },
        {
          key: "dependency",
          kind: "lookup",
          label: "Depends on",
          value: "",
          options: [{ value: "payments", label: "payments" }],
          onChange: overrides.onDependency ?? vi.fn(),
          onSearch: overrides.onSearch ?? vi.fn(),
          placeholder: "Search services",
        },
        {
          key: "created",
          kind: "date-range",
          label: "Created",
          from: "",
          to: "",
          onApply: vi.fn(),
        },
        {
          key: "latency",
          kind: "duration",
          label: "Latency",
          value: {},
          unit: "ms",
          onChange: vi.fn(),
        },
      ];
      render(<FilterBar variant="menu" autoSubmit={false} filters={filters} />);
      fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    }

    it("shows each filter's icon in the left column", () => {
      renderRich();

      const tab = screen.getByRole("tab", { name: "Owner" });
      expect(within(tab).getByTestId(ICON_ID)).toBeInTheDocument();
    });

    it("sizes an <Icon> filter icon to the column without turning it into a badge chip", () => {
      const TAB_ICON_PX = "14";
      render(
        <FilterBar
          variant="menu"
          autoSubmit={false}
          filters={[
            { key: "health", kind: "text", label: "Health", icon: <Icon icon={UiPulse} />, value: "", onChange: vi.fn() },
          ]}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Filter" }));

      const tab = screen.getByRole("tab", { name: "Health" });
      const glyph = tab.querySelector("svg") as SVGElement;
      expect({
        chips: tab.querySelectorAll(".rounded-full").length,
        width: glyph.style.width,
        height: glyph.getAttribute("height"),
      }).toEqual({ chips: 0, width: "", height: TAB_ICON_PX });
    });

    it("forwards the typed query of a single lookup to onSearch for remote typeahead", async () => {
      const onSearch = vi.fn();
      render(
        <FilterBar
          autoSubmit={false}
          filters={[
            {
              key: "dependency",
              kind: "lookup",
              label: "Depends on",
              value: "",
              options: [{ value: "payments", label: "payments" }],
              onChange: vi.fn(),
              onSearch,
            },
          ]}
        />,
      );

      const input = screen.getByRole("combobox");
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: SEARCH_QUERY } });

      await waitFor(() => expect(onSearch).toHaveBeenCalledWith(SEARCH_QUERY));
    });

    it("shows a lookup's options as the right column itself, open without focusing or clicking the field", () => {
      renderRich();
      fireEvent.click(screen.getByRole("tab", { name: "Depends on" }));

      const panel = screen.getByRole("tabpanel");
      const listbox = within(panel).getByRole("listbox");

      expect(listbox.style.position).toBe("");
      expect(within(listbox).getByRole("option", { name: /payments/ })).toBeInTheDocument();
    });

    it("renders the lookup list headless: no border, rounding, height cap or scroll of its own", () => {
      renderRich();
      fireEvent.click(screen.getByRole("tab", { name: "Depends on" }));

      const listbox = within(screen.getByRole("tabpanel")).getByRole("listbox");

      expect(listbox.className.split(" ").filter((name) => /^(border|rounded|overflow|max-h|shadow|p-)/.test(name))).toEqual([]);
    });

    it("stages a picked lookup option and keeps the list open for the next pick", () => {
      const onDependency = vi.fn();
      renderRich({ onDependency });
      fireEvent.click(screen.getByRole("tab", { name: "Depends on" }));

      fireEvent.mouseDown(within(screen.getByRole("tabpanel")).getByRole("option", { name: /payments/ }));

      expect(onDependency).not.toHaveBeenCalled();
      expect(within(screen.getByRole("tabpanel")).getByRole("listbox")).toBeInTheDocument();

      fireEvent.click(inMenu().getByRole("button", { name: "Apply" }));
      expect(onDependency).toHaveBeenCalledExactlyOnceWith("payments");
    });

    it("requests the lookup's initial options from onSearch as soon as its panel opens", async () => {
      const onSearch = vi.fn();
      renderRich({ onSearch });
      fireEvent.click(screen.getByRole("tab", { name: "Depends on" }));

      await waitFor(() => expect(onSearch).toHaveBeenCalledWith(""));
    });

    it("renders the date range inline in the right column with no trigger button or popup", () => {
      renderRich();

      fireEvent.click(screen.getByRole("tab", { name: "Created" }));
      const panel = within(screen.getByRole("tabpanel"));

      expect(panel.queryByRole("button", { name: "Created filter" })).toBeNull();
      expect(panel.getByRole("textbox", { name: "Created from" })).toBeInTheDocument();
      expect(panel.getByRole("textbox", { name: "Created to" })).toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: "Created" })).toBeNull();
    });

    it("expands a month calendar inline below the date input and writes the picked day into it", () => {
      renderRich();
      fireEvent.click(screen.getByRole("tab", { name: "Created" }));
      const panel = within(screen.getByRole("tabpanel"));

      fireEvent.click(panel.getByRole("button", { name: "Pick Created from" }));
      fireEvent.click(panel.getAllByRole("button", { name: PICKED_DAY_PATTERN })[0]!);

      expect((panel.getByRole("textbox", { name: "Created from" }) as HTMLInputElement).value).toMatch(
        PICKED_DAY_PATTERN,
      );
    });

    it("renders the duration editor in the right column", () => {
      renderRich();
      fireEvent.click(screen.getByRole("tab", { name: "Latency" }));
      expect(within(screen.getByRole("tabpanel")).getByRole("textbox", { name: "Latency minimum" })).toBeInTheDocument();
    });
  });

  it("keeps filters inline when the variant is not menu", () => {
    render(
      <FilterBar
        filters={[{ key: "owner", kind: "text", label: "Owner", value: "", onChange: vi.fn() }]}
      />,
    );

    expect(screen.getByLabelText("Owner")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Filter" })).toBeNull();
  });
});
