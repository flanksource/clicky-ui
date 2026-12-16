import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GitBranchPicker, GitRefPicker } from "./GitPickers";

const sha = "a".repeat(40);
const branches = [
  { name: "refs/heads/feature/auth/login", sha, author: "Alex Morgan" },
  { name: "feature/auth/logout", sha },
  { name: "feature/admin/login", sha },
];

describe("Git branch browsing", () => {
  it("hides common folders, restores expansion after search and emits the original branch", () => {
    const onChange = vi.fn();
    render(<GitBranchPicker items={branches} value="" onChange={onChange} />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    expect(screen.queryByText("feature")).toBeNull();
    fireEvent.mouseDown(screen.getByRole("treeitem", { name: "auth", expanded: false }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getAllByText("login")).toHaveLength(1);
    fireEvent.change(input, { target: { value: "login" } });
    expect(screen.getAllByRole("option").map(row => row.title.split("\n")[0])).toEqual([
      "refs/heads/feature/auth/login", "refs/heads/feature/admin/login",
    ]);
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.mouseDown(screen.getByText("login"));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("refs/heads/feature/auth/login", branches[0]);
  });

  it("opens selected ancestors and navigates nested folders from an inline chip", () => {
    const onChange = vi.fn();
    render(<GitBranchPicker variant="inline" items={[...branches, { name: "main", sha }]}
      value="refs/heads/feature/auth/login" onChange={onChange} />);
    const chip = screen.getByRole("combobox");
    expect(chip).toHaveTextContent("feature/auth/login");
    fireEvent.click(chip);
    const input = screen.getByRole("textbox");
    const press = (key: string) => fireEvent.keyDown(input, { key });
    expect(screen.getByRole("treeitem", { selected: true })).toHaveTextContent("login");
    press("ArrowDown");
    press("ArrowRight");
    press("ArrowLeft");
    expect(screen.queryByText("login")).toBeNull();
    press("Enter");
    press("ArrowRight");
    press("ArrowDown");
    press("Enter");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("refs/heads/feature/auth/logout", branches[1]);
  });

  it("keeps just the final segment for a single branch while retaining its full caption", () => {
    render(<GitBranchPicker items={branches.slice(0, 1)} value="refs/heads/feature/auth/login" onChange={vi.fn()} />);
    const input = screen.getByRole("combobox");
    expect(input).toHaveValue("feature/auth/login");
    fireEvent.focus(input);
    expect(screen.getByText("login")).toBeVisible();
  });

  it("keeps custom refs selectable and folders out of the submitted value", () => {
    const onChange = vi.fn();
    render(<GitRefPicker allowCustomRef items={branches.map(item => ({ ...item, kind: "branch" }))}
      value="" onChange={onChange} />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.mouseDown(screen.getByText("admin"));
    fireEvent.change(input, { target: { value: "refs/pull/123/head" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("refs/pull/123/head", undefined);
  });

  it("derives folders before limiting branches, keeps tags flat and searches beyond the first page", () => {
    const items = Array.from({ length: 50 }, (_, i) => ({ kind: "branch" as const, name: `fix/issue-${i}`, sha }));
    render(<GitRefPicker items={[...items, { kind: "branch", name: "main", sha }, { kind: "tag", name: "v1/latest", sha }]}
      value="" onChange={vi.fn()} />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    expect(screen.getByText("fix")).toBeVisible();
    expect(screen.getByText("v1/latest")).toBeVisible();
    fireEvent.change(input, { target: { value: "main" } });
    expect(screen.getByText("main")).toBeVisible();
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.focus(input);
    expect(screen.queryByText("main")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show 1 more branches" }));
    expect(screen.getByText("main")).toBeVisible();
  });
});
