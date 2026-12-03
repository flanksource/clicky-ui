import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SearchInput } from "./SearchInput";

describe("SearchInput", () => {
  it("emits typed input via onChange", () => {
    const onChange = vi.fn();
    render(<SearchInput value="" onChange={onChange} />);
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "faro" },
    });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("faro");
  });

  it("renders the keyboard shortcut hint by default", () => {
    render(<SearchInput value="" onChange={() => {}} />);
    expect(screen.getByText("⌘K")).toBeInTheDocument();
  });

  it("hides the shortcut hint when shortcut is null", () => {
    render(<SearchInput value="" onChange={() => {}} shortcut={null} />);
    expect(screen.queryByText("⌘K")).not.toBeInTheDocument();
  });

  it("clears a typed query with its clear button and hides the button when empty", () => {
    const onChange = vi.fn();
    const { rerender } = render(<SearchInput value="title" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("");
    rerender(<SearchInput value="" onChange={onChange} />);
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
  });

  it("omits the clear button when clearable is false", () => {
    render(<SearchInput value="title" onChange={() => {}} clearable={false} />);
    expect(screen.queryByRole("button", { name: "Clear search" })).not.toBeInTheDocument();
  });

  it("invokes onShortcut on ⌘K / Ctrl+K", () => {
    const onShortcut = vi.fn();
    render(
      <SearchInput value="" onChange={() => {}} onShortcut={onShortcut} />,
    );
    fireEvent.keyDown(document, { key: "k", metaKey: true });
    expect(onShortcut).toHaveBeenCalledOnce();
  });
});
