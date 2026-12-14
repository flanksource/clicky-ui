import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContextBadges } from "./ContextBadges";
import type { ChatContextItem, ContextTypeConfig } from "./context";

const items: ChatContextItem[] = [
  { id: "a", type: "record", label: "Order 42", fields: { total: "1.2k" } },
  { id: "b", type: "doc", label: "Q3 report" },
];

const typeConfig: ContextTypeConfig = {
  record: { className: "text-blue-600 bg-blue-50" },
};

describe("ContextBadges", () => {
  it("links configured labels and leaves removal independent", () => {
    const remove = vi.fn();
    render(<ContextBadges items={items} onRemove={remove} typeConfig={{ record: { href: item => "/records/" + item.id } }} />);
    const link = screen.getByRole("link", { name: "Order 42" });
    expect(link).toHaveAttribute("href", "/records/a");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    const button = screen.getByRole("button", { name: "Remove Order 42" });
    expect(link).not.toContainElement(button);
    fireEvent.click(button);
    expect(remove).toHaveBeenCalledWith("a");
  });

  it("renders a chip per item with label and field detail", () => {
    render(<ContextBadges items={items} typeConfig={typeConfig} />);
    expect(screen.getByText("Order 42")).toBeInTheDocument();
    expect(screen.getByText("Q3 report")).toBeInTheDocument();
    expect(screen.getByText("1.2k")).toBeInTheDocument();
  });

  it("applies the per-type class from typeConfig", () => {
    render(<ContextBadges items={items} typeConfig={typeConfig} />);
    expect(screen.getByTestId("context-badge-record").className).toContain("bg-blue-50");
  });

  it.each([
    ["info", "--clicky-info-"],
    ["success", "--clicky-success-"],
    ["warning", "--clicky-warning-"],
    ["danger", "--clicky-error-"],
  ] as const)("styles a %s tone from the %s* theme tokens, not Tailwind palette classes", (tone, tokenPrefix) => {
    render(<ContextBadges items={items} typeConfig={{ record: { tone } }} />);
    const className = screen.getByTestId("context-badge-record").className;
    expect(className).toContain(`var(${tokenPrefix}`);
    expect(className).not.toMatch(/\b(?:bg|text|border)-(?:blue|green|emerald|amber|red|rose|sky)-\d+/);
  });

  it("styles a neutral tone with the muted tokens and leaves unconfigured types on the same neutral default", () => {
    render(<ContextBadges items={items} typeConfig={{ record: { tone: "neutral" } }} />);
    const toned = screen.getByTestId("context-badge-record").className;
    const fallback = screen.getByTestId("context-badge-doc").className;
    expect(toned).toContain("bg-muted");
    expect(toned).toContain("text-muted-foreground");
    expect(fallback).toContain("bg-muted");
  });

  it("appends an explicit className after the tone so it can still override", () => {
    render(<ContextBadges items={items} typeConfig={{ record: { tone: "info", className: "font-bold" } }} />);
    const className = screen.getByTestId("context-badge-record").className;
    expect(className).toContain("font-bold");
    expect(className).toContain("var(--clicky-info-");
  });

  it("renders nothing for an empty list", () => {
    const { container } = render(<ContextBadges items={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it("omits remove controls when read-only (no onRemove)", () => {
    render(<ContextBadges items={items} />);
    expect(screen.queryByTestId("context-badge-remove")).not.toBeInTheDocument();
  });

  it("calls onRemove with the item id when a chip is dismissed", () => {
    const onRemove = vi.fn();
    render(<ContextBadges items={items} onRemove={onRemove} />);
    fireEvent.click(screen.getAllByTestId("context-badge-remove")[0]!);
    expect(onRemove).toHaveBeenCalledWith("a");
  });

  it("omits the expand control for items without a preview", () => {
    render(<ContextBadges items={items} />);
    expect(screen.queryByTestId("context-badge-expand")).not.toBeInTheDocument();
  });

  it("opens a modal rendering the full preview markdown when the chip is expanded", async () => {
    const withPreview: ChatContextItem[] = [
      { id: "c", type: "cell", label: "Cash flow cell", preview: "# Cash Flow\n\nfull markdown supplied to the model" },
    ];
    render(<ContextBadges items={withPreview} />);
    expect(screen.queryByText(/full markdown supplied to the model/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("context-badge-expand"));
    // Markdown swaps its preformatted fallback for Streamdown once that optional
    // import resolves, so query and assert inside one retried callback — a node
    // captured by findBy* can be detached by that swap before the assertion.
    await waitFor(() =>
      expect(
        screen.getByText(/full markdown supplied to the model/),
      ).toBeInTheDocument(),
    );
  });
});
