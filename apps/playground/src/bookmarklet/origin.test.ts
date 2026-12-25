import { expect, it } from "vitest";
import { bookmarkletFrame, bookmarkletParentOrigin, matchesBookmarkletParent } from "./origin";

const frame = { playground: "http://localhost:5274/__playground/bookmarklet.js", documentUrl: "https://example.com/docs?a=1", session: "s-1" };

it("frames the playground panel directly for bookmarklets", () => {
  expect(bookmarkletFrame(frame)).toEqual({
    src: "http://localhost:5274/?bookmarklet=1&parentOrigin=https%3A%2F%2Fexample.com&session=s-1",
    origin: "http://localhost:5274",
  });
});

it("normalizes file documents and accepts only their opaque origin representations", () => {
  expect(bookmarkletParentOrigin("file:///documents/report.html")).toBe("null");
  expect(bookmarkletParentOrigin("https://example.com/report")).toBe("https://example.com");
  expect(matchesBookmarkletParent({ expected: "null", received: "file://" })).toBe(true);
  expect(matchesBookmarkletParent({ expected: "null", received: "null" })).toBe(true);
  expect(matchesBookmarkletParent({ expected: "null", received: "https://example.com" })).toBe(false);
  expect(matchesBookmarkletParent({ expected: "https://example.com", received: "null" })).toBe(false);
});
