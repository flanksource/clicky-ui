import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommentEditor } from "./CommentEditor";
import { setCommentDraft } from "../test/comment-editor";
import { vocabularyHref, type CommentVocabulary } from "./comment-vocabulary";

const item = { catalog: "example", type: "box", id: "box/header", label: "Header", description: "Role-coloured header", references: ["src/boxes.ts"] };
const vocabulary: CommentVocabulary = { items: [item], renderPreview: entry => <span>Preview: {entry.id}</span> };
describe("CommentEditor", () => {
  it("focuses the editor when an autofocused composer mounts", () => {
    render(<CommentEditor value="Saved draft" onChange={vi.fn()} mentionables={[]} autoFocus />);

    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("applies a restored body to the DOM when the controlled value changes", () => {
    const onChange = vi.fn();
    const { rerender } = render(<CommentEditor value="" onChange={onChange} mentionables={[]} />);

    rerender(<CommentEditor value="Saved draft" onChange={onChange} mentionables={[]} />);

    expect(screen.getByRole("textbox")).toHaveTextContent("Saved draft");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("previews an item before keyboard insertion and reserves Enter for selection", async () => {
    const submit = vi.fn();
    const change = vi.fn();
    render(<CommentEditor value="" onChange={change} vocabulary={vocabulary} mentionables={[]} onSubmit={submit} />);
    const editor = screen.getByRole("textbox");
    setCommentDraft(editor, "@box/");
    expect(screen.getByText("Preview: box/header")).toBeInTheDocument();
    expect(editor).toHaveTextContent("@box/");
    fireEvent.keyDown(editor, { key: "Enter" });
    await waitFor(() => expect(change).toHaveBeenLastCalledWith(`[Header](${vocabularyHref(item)}) `));
    expect(submit).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    fireEvent.keyDown(editor, { key: "Enter" });
    expect(submit).toHaveBeenCalledOnce();
  });
  it("uses the latest mention handler when Enter selects an open result", async () => {
    const person = { id: "alex", name: "Alex", kind: "user" } as const;
    const props = { value: "", onChange: vi.fn(), mentionables: [person] };
    const previous = vi.fn();
    const current = vi.fn();
    const { rerender } = render(<CommentEditor {...props} onMentionSelect={previous} />);
    const editor = screen.getByRole("textbox");
    setCommentDraft(editor, "@al");
    rerender(<CommentEditor {...props} onMentionSelect={current} />);
    fireEvent.keyDown(editor, { key: "Enter" });
    await waitFor(() => expect(props.onChange).toHaveBeenLastCalledWith("@Alex "));
    expect(current).toHaveBeenCalledWith(person);
    expect(previous).not.toHaveBeenCalled();
  });

  it("preserves the matching option when filtering moves it to the first position", () => {
    render(<CommentEditor value="" onChange={vi.fn()} mentionables={[
      { id: "sam", name: "Sam", kind: "user" },
      { id: "alex", name: "Alex", kind: "user" },
    ]} />);
    const editor = screen.getByRole("textbox");
    setCommentDraft(editor, "@");
    const option = screen.getByRole("option", { name: "@Alex" });
    setCommentDraft(editor, "@al");
    expect(screen.getByRole("option", { name: "@Alex" })).toBe(option);
  });

  it("dismisses the picker before cancelling the composer", () => {
    const cancel = vi.fn();
    render(<CommentEditor value="" onChange={() => {}} vocabulary={vocabulary} mentionables={[]} onCancel={cancel} />);
    const editor = screen.getByRole("textbox");
    setCommentDraft(editor, "@");
    fireEvent.keyDown(editor, { key: "Escape" });
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.keyDown(editor, { key: "Escape" });
    expect(cancel).toHaveBeenCalledOnce();
  });
});
