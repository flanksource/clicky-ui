// @vitest-environment node
import { expect, it } from "vitest";
import { project, type NativeComment } from "./comments-projection";

const agent = (id: string) => ({ kind: "agent", id, label: id });

function handedOff(assignee: Exclude<NativeComment["assignee"], undefined>, replyBy: string): NativeComment {
  return {
    id: "c1",
    bodyMarkdown: "Fix this",
    author: { kind: "user", id: "user:You", label: "You" },
    target: { uri: "gavel://project/x/pages/demo", scopeUri: "gavel://project/x", kind: "page" },
    status: "open",
    phase: "active",
    assignee,
    version: 1,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    content: {
      playground: { page: "demo", body: "Fix this" },
      agentRun: { sessionId: "s1", requestedAt: "2026-01-01T00:01:00Z", state: "sent" },
    },
    messages: [{ id: "m1", bodyMarkdown: "Done", author: agent(replyBy), createdAt: "2026-01-01T00:02:00Z" }],
  };
}

it.each([
  { reply: "the assignee's reply", assignee: agent("gavel:fixer"), by: "gavel:fixer", sessionId: "s1" },
  { reply: "an agent reply on a thread with no agent assignee", assignee: null, by: "gavel:fixer", sessionId: "s1" },
  { reply: "a reply by another agent than the assignee", assignee: agent("gavel:fixer"), by: "claude:other", sessionId: undefined },
])("names the hand-off's session on $reply only when it is from the run", ({ assignee, by, sessionId }) => {
  expect(project(handedOff(assignee, by))[1]!.author?.sessionId).toBe(sessionId);
});

it("serves attachments through the playground comments route", () => {
  const thread = handedOff(null, "gavel:fixer");
  thread.content!.playground!.element = { source: "page.tsx", html: "<div></div>" };
  thread.attachments = [{ id: "a1", name: "screenshot.png" }];
  expect(project(thread)[0]!.element?.screenshot).toEqual({ status: "captured", filename: "screenshot.png", url: "/__playground/comments/c1/attachments/a1" });
});
