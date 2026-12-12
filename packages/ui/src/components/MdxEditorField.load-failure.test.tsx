import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const attempts = vi.hoisted(() => ({ count: 0, failuresLeft: 1 }));

vi.mock("@mdxeditor/editor", async (importOriginal) => {
  attempts.count += 1;
  if (attempts.failuresLeft > 0) {
    attempts.failuresLeft -= 1;
    throw new Error("chunk 42 failed to fetch");
  }
  return importOriginal();
});

import { MdxEditorField } from "./MdxEditorField";

describe("MdxEditorField when the rich editor fails to load", () => {
  it("says so, reports it through onError, keeps the source editable, and recovers on retry", async () => {
    const onError = vi.fn();
    const onChange = vi.fn();
    render(<MdxEditorField value="# Plan" onChange={onChange} onError={onError} />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/^Rich text editor could not be loaded: .+/);
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0]![0]).toEqual({ kind: "load", message: expect.stringMatching(/\S/) });
    expect(alert).toHaveTextContent(onError.mock.calls[0]![0].message);

    fireEvent.change(screen.getByRole("textbox", { name: "Markdown source" }), { target: { value: "# Edited" } });
    expect(onChange).toHaveBeenCalledWith("# Edited");

    fireEvent.click(screen.getByRole("button", { name: "Retry rich text" }));
    expect(await screen.findByRole("heading", { name: "Plan" }, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(attempts.count).toBe(2);
  }, 15_000);
});
