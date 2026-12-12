import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useBrowserRouter, useMemoryRouter, useRouter } from "./router";
import { RouterProvider } from "./RouterProvider";

function MemoryHarness() {
  const router = useMemoryRouter("/a");
  return (
    <div>
      <span data-testid="path">{router.pathname}</span>
      {router.renderLink({ to: "/b", children: "Go B", key: "b" })}
      {router.renderLink({ to: "/d", children: "Pinned", key: "d", draggable: false })}
      <button onClick={() => router.navigate("/c")}>nav C</button>
    </div>
  );
}

function BrowserLinkHarness() {
  const router = useBrowserRouter();
  return router.renderLink({ to: "/d", children: "Pinned", key: "d", draggable: false });
}

describe("renderLink draggable", () => {
  it("forwards draggable=false to the anchor in both adapters", () => {
    render(<MemoryHarness />);
    expect(screen.getByRole("link", { name: "Pinned" })).toHaveAttribute("draggable", "false");
    expect(screen.getByRole("link", { name: "Go B" })).not.toHaveAttribute("draggable");
  });

  it("forwards draggable=false in the browser adapter", () => {
    render(<BrowserLinkHarness />);
    expect(screen.getByRole("link", { name: "Pinned" })).toHaveAttribute("draggable", "false");
  });
});

function RouterConsumer() {
  const { pathname, renderLink } = useRouter();
  return (
    <div>
      <span data-testid="path">{pathname}</span>
      {renderLink({ to: "/x", children: "X", key: "x" })}
    </div>
  );
}

function BrowserSearchHarness() {
  const router = useBrowserRouter();
  return (
    <div>
      <span data-testid="search">{window.location.search}</span>
      <button onClick={() => router.navigate(`${window.location.pathname}?file=model.scad`)}>
        select file
      </button>
    </div>
  );
}

describe("useMemoryRouter", () => {
  it("updates pathname when its link is clicked, without touching window.location", () => {
    render(<MemoryHarness />);
    expect(screen.getByTestId("path").textContent).toBe("/a");
    const before = window.location.pathname;

    fireEvent.click(screen.getByRole("link", { name: "Go B" }));
    expect(screen.getByTestId("path").textContent).toBe("/b");
    expect(window.location.pathname).toBe(before);
  });

  it("updates pathname via imperative navigate", () => {
    render(<MemoryHarness />);
    fireEvent.click(screen.getByRole("button", { name: "nav C" }));
    expect(screen.getByTestId("path").textContent).toBe("/c");
  });
});

describe("RouterAdapter search and hash", () => {
  function LocationHarness({ initial }: { initial: string }) {
    const router = useMemoryRouter(initial);
    return (
      <div>
        <span data-testid="path">{router.pathname}</span>
        <span data-testid="search">{router.search}</span>
        <span data-testid="hash">{router.hash}</span>
        <button onClick={() => router.navigate("/next?tab=b#top")}>go</button>
      </div>
    );
  }

  it("splits the memory router location into pathname, search and hash", () => {
    render(<LocationHarness initial="/a?x=1#frag" />);
    expect({
      path: screen.getByTestId("path").textContent,
      search: screen.getByTestId("search").textContent,
      hash: screen.getByTestId("hash").textContent,
    }).toEqual({ path: "/a", search: "?x=1", hash: "#frag" });
    fireEvent.click(screen.getByRole("button", { name: "go" }));
    expect({
      path: screen.getByTestId("path").textContent,
      search: screen.getByTestId("search").textContent,
      hash: screen.getByTestId("hash").textContent,
    }).toEqual({ path: "/next", search: "?tab=b", hash: "#top" });
  });

  it("exposes the browser location search and hash", () => {
    window.history.replaceState(window.history.state, "", "/browse?q=abc#h");
    function BrowserHarness() {
      const router = useBrowserRouter();
      return <span data-testid="loc">{`${router.pathname}|${router.search}|${router.hash}`}</span>;
    }
    render(<BrowserHarness />);
    expect(screen.getByTestId("loc").textContent).toBe("/browse|?q=abc|#h");
    window.history.replaceState(window.history.state, "", "/");
  });
});

describe("useRouter", () => {
  it("falls back to a browser adapter whose <a href> navigates client-side", () => {
    render(<RouterConsumer />);
    // jsdom's default location is http://localhost/ → pathname "/".
    expect(screen.getByTestId("path").textContent).toBe("/");
    const link = screen.getByRole("link", { name: "X" });
    expect(link.getAttribute("href")).toBe("/x");

    // A primary click navigates via the History API (no full-page reload).
    fireEvent.click(link);
    expect(window.location.pathname).toBe("/x");
    expect(screen.getByTestId("path").textContent).toBe("/x");
  });

  it("returns the provided adapter when wrapped in RouterProvider", () => {
    function Provided() {
      const adapter = useMemoryRouter("/provided");
      return (
        <RouterProvider adapter={adapter}>
          <RouterConsumer />
        </RouterProvider>
      );
    }
    render(<Provided />);
    expect(screen.getByTestId("path").textContent).toBe("/provided");
  });

  it("re-renders browser consumers when only the query string changes", () => {
    window.history.replaceState(window.history.state, "", "/customize");
    render(<BrowserSearchHarness />);

    fireEvent.click(screen.getByRole("button", { name: "select file" }));

    expect(screen.getByTestId("search")).toHaveTextContent("?file=model.scad");
  });
});
