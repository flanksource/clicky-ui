import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CommentProvider } from "@flanksource/clicky-ui";
import { PlaygroundCommentReview } from "./PlaygroundCommentReview";
import { PLAYGROUND_COMMENT_CONFIG, type PageComment } from "./useComments";

afterEach(cleanup);

const resolved = (id: string, page: string): PageComment => ({ id, page, body: `Fix ${id}`, status: "resolved", author: null, createdAt: "2026-11-03T00:00:00Z" });
const noop = async () => {};
const review = (selectedId: string) => (
  <CommentProvider persistenceKey="review" comments={[]} config={PLAYGROUND_COMMENT_CONFIG}>
    <PlaygroundCommentReview
      allComments={[resolved("one", "alpha"), resolved("two", "beta")]}
      selectedId={selectedId}
      config={PLAYGROUND_COMMENT_CONFIG}
      anchorLabels={{}}
      formatAnchorLabel={anchor => anchor}
      onSelect={vi.fn()}
      onClose={noop}
      onCommentAndReopen={noop}
      onReply={noop}
      onExit={vi.fn()}
    />
  </CommentProvider>
);
const draft = () => screen.getByLabelText<HTMLTextAreaElement>("Comment before reopening");

it("keeps each comment's reopen draft when the review is taken away and shown again", () => {
  const first = render(review("one"));
  fireEvent.change(draft(), { target: { value: "Still misaligned" } });
  first.unmount();

  const other = render(review("two"));
  expect(draft().value).toBe("");
  other.unmount();

  render(review("one"));
  expect(draft().value).toBe("Still misaligned");
});
