import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UiLock } from "../icons";
import { SegmentedControl, type SegmentedOption } from "./SegmentedControl";

const OPTIONS: SegmentedOption[] = [
  { id: "me", label: "Mine" },
  { id: "all", label: "All" },
  { id: "bots", label: "Bots" },
];

function Controlled({ initial = "all" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <SegmentedControl
      aria-label="Scope"
      value={value}
      onChange={setValue}
      options={OPTIONS}
    />
  );
}

describe("SegmentedControl", () => {
  it("uses the density control height for the default md track", () => {
    render(<Controlled initial="all" />);
    expect(screen.getByRole("radiogroup", { name: "Scope" })).toHaveClass(
      "h-control-h",
    );
  });

  it("keeps sm as an explicit compact segmented control", () => {
    render(
      <SegmentedControl
        aria-label="Scope"
        value="all"
        onChange={() => {}}
        options={OPTIONS}
        size="sm"
      />,
    );
    expect(screen.getByRole("radiogroup", { name: "Scope" })).not.toHaveClass(
      "h-control-h",
    );
  });

  it("marks the selected option via aria-checked", () => {
    render(<Controlled initial="all" />);
    expect(screen.getByRole("radio", { name: "All" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("radio", { name: "Mine" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  // The selected segment is filled with the primary colour, so it reads at a
  // glance against the muted track rather than relying on a faint shadow.
  it("fills the selected segment with the primary colour and leaves the others unfilled", () => {
    render(<Controlled initial="all" />);
    expect(screen.getByRole("radio", { name: "All" })).toHaveClass(
      "bg-primary",
      "text-primary-foreground",
    );
    expect(screen.getByRole("radio", { name: "Mine" })).not.toHaveClass("bg-primary");
  });

  it("emits the clicked option id", () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        aria-label="Scope"
        value="all"
        onChange={onChange}
        options={OPTIONS}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Mine" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("me");
  });

  it("moves selection to the next option on ArrowRight", () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        aria-label="Scope"
        value="me"
        onChange={onChange}
        options={OPTIONS}
      />,
    );
    fireEvent.keyDown(screen.getByRole("radio", { name: "Mine" }), {
      key: "ArrowRight",
    });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("all");
  });

  it("does not emit for a disabled option", () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        aria-label="Range"
        value="day"
        onChange={onChange}
        options={[
          { id: "day", label: "Day" },
          { id: "week", label: "Week", disabled: true },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "Week" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("renders large wrapped options with descriptions", () => {
    render(
      <SegmentedControl
        aria-label="Permission preset"
        value="edit"
        onChange={() => {}}
        size="lg"
        wrap
        options={[
          {
            id: "edit",
            label: "Edit",
            description: "Edits auto, shell asks.",
          },
          {
            id: "plan",
            label: "Plan",
            description: "Writes off.",
          },
        ]}
      />,
    );

    expect(screen.getByRole("radio", { name: /Edit/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByText("Edits auto, shell asks.")).toBeInTheDocument();
    expect(screen.getByText("Edits auto, shell asks.")).not.toHaveClass(
      "truncate",
    );
    expect(screen.getByText("Edits auto, shell asks.")).toHaveClass(
      "whitespace-normal",
    );
    expect(
      screen.getByRole("radiogroup", { name: "Permission preset" }),
    ).toHaveClass("flex-wrap");
  });

  it("renders an option marker as a muted suffix that becomes the segment's accessible description", () => {
    render(
      <SegmentedControl
        aria-label="Scope"
        value="all"
        onChange={() => {}}
        options={[{ id: "me", label: "Mine", marker: "default" }, ...OPTIONS.slice(1)]}
      />,
    );
    const mine = screen.getByRole("radio", { name: "Mine" });
    expect(mine).toHaveAccessibleDescription("default");
    expect(mine).toHaveTextContent("Minedefault");
    expect(screen.getByRole("radio", { name: "All" })).not.toHaveAccessibleDescription();
  });

  it("styles an implied option distinctly while leaving it unchecked and keyboard-reachable", () => {
    render(
      <SegmentedControl
        aria-label="Scope"
        value=""
        onChange={() => {}}
        options={OPTIONS.map((option) => (option.id === "bots" ? { ...option, implied: true } : option))}
      />,
    );
    const bots = screen.getByRole("radio", { name: "Bots" });
    expect({
      checked: bots.getAttribute("aria-checked"),
      implied: bots.getAttribute("data-implied"),
      tabIndex: bots.tabIndex,
      dashed: bots.classList.contains("border-dashed"),
      card: bots.classList.contains("bg-card"),
    }).toEqual({ checked: "false", implied: "true", tabIndex: 0, dashed: true, card: false });
  });

  it("ignores implied while another option is selected", () => {
    render(
      <SegmentedControl
        aria-label="Scope"
        value="all"
        onChange={() => {}}
        options={OPTIONS.map((option) => (option.id === "bots" ? { ...option, implied: true } : option))}
      />,
    );
    const bots = screen.getByRole("radio", { name: "Bots" });
    expect({ implied: bots.hasAttribute("data-implied"), tabIndex: bots.tabIndex }).toEqual({
      implied: false,
      tabIndex: -1,
    });
  });

  it("applies option icon and active styling without coloring inactive segments", () => {
    render(
      <SegmentedControl
        aria-label="Access"
        value="read"
        onChange={() => {}}
        options={[
          {
            id: "read",
            label: "Read only",
            icon: UiLock,
            iconClassName: "text-sky-700",
            activeClassName: "border-sky-500 bg-sky-100",
          },
          {
            id: "full",
            label: "Full access",
            activeClassName: "border-rose-500 bg-rose-100",
          },
        ]}
      />,
    );

    const selected = screen.getByRole("radio", { name: "Read only" });
    expect(selected).toHaveClass("border-sky-500", "bg-sky-100");
    expect(selected.querySelector("svg")).toHaveClass("text-sky-700");
    expect(screen.getByRole("radio", { name: "Full access" })).not.toHaveClass(
      "border-rose-500",
      "bg-rose-100",
    );
  });
});
