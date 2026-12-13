import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { EventSourceProvider } from "../hooks/event-source-provider";
import { ChangeEvents } from "./ChangeEvents";

it("tracks the first available resource until the user selects a feed", () => {
  const factory = vi.fn((url: string) => Object.assign(new EventTarget(), {
    readyState: 1, url, onopen: null, onerror: null, onmessage: null, close: vi.fn(),
  }));
  const view = (resources: string[]) => <EventSourceProvider value={factory}><ChangeEvents resources={resources} /></EventSourceProvider>;
  const { rerender } = render(view(["prs", "projects"]));
  rerender(view(["projects", "prs"]));
  expect(screen.getByLabelText("Resource")).toHaveValue("projects");
  fireEvent.change(screen.getByLabelText("Resource"), { target: { value: "prs" } });
  rerender(view(["todos", "prs"]));
  expect(screen.getByLabelText("Resource")).toHaveValue("prs");
  const stream = factory.mock.results.at(-1)!.value;
  act(() => stream.dispatchEvent(new Event("reset")));
  act(() => stream.dispatchEvent(new Event("open")));
  expect(screen.getByText(/Cursor expired/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reconnect" }));
  expect(stream.close).toHaveBeenCalledOnce();
  expect(screen.getByText(/Connecting…/)).toBeInTheDocument();
});

it("holds the displayed changes while paused and closes old subscriptions", async () => {
  const close = vi.fn();
  const source = Object.assign(new EventTarget(), { readyState: 1, url: "/events", onopen: null, onerror: null, onmessage: null, close });
  const factory = vi.fn(() => source);
  const { unmount } = render(
    <EventSourceProvider value={factory}>
      <ChangeEvents resources={["prs", "projects"]} />
    </EventSourceProvider>,
  );
  expect(factory).toHaveBeenCalledWith("/api/v1/devtools/events/prs");
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  act(() => {
    source.dispatchEvent(
      new MessageEvent("updated", {
        lastEventId: "1-0",
        data: JSON.stringify({
          kind: "updated",
          key: "repo/42",
          at: "2026-10-01T09:00:00Z",
          serverTiming: "total;dur=10, cache.l1;dur=2, db;dur=6",
        }),
      }),
    );
  });
  expect(screen.queryByText("repo/42")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Resume" }));
  expect(await screen.findByText("repo/42")).toBeTruthy();
  expect(screen.getByRole("img", { name: /L1.*2.*DB.*6.*Other.*2/ })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Clear events" }));
  expect(screen.queryByText("repo/42")).toBeNull();
  fireEvent.change(screen.getByLabelText("Resource"), { target: { value: "projects" } });
  expect(factory).toHaveBeenLastCalledWith("/api/v1/devtools/events/projects");
  expect(close).toHaveBeenCalledOnce();
  unmount();
  expect(close).toHaveBeenCalledTimes(2);
});
