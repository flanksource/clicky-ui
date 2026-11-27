import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryBrowser } from "./QueryBrowser";
import { QueryBrowserExecutionError } from "./QueryBrowser.types";

const SEED = "SELECT * FROM calls";
const OPTIONS = { recording: "rec-1" };

function setup(props: Partial<Parameters<typeof QueryBrowser>[0]> = {}, result: unknown = { rows: [{ method: "pay" }] }) {
  const execute = vi.fn().mockResolvedValue(result);
  const element = (extra: Partial<Parameters<typeof QueryBrowser>[0]> = {}) => (
    <QueryBrowser id="run-on-mount" language="sql" initialQuery={SEED} initialOptions={OPTIONS} execute={execute} {...props} {...extra} />
  );
  return { execute, element };
}

describe("QueryBrowser runOnMount", () => {
  beforeEach(() => window.localStorage.clear());

  it("runs the seeded query once on mount, with the seeded options, and shows the rows", async () => {
    const { execute, element } = setup({ runOnMount: true });
    render(element());

    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
    expect(execute).toHaveBeenCalledWith({ query: SEED, options: OPTIONS });
    expect(await screen.findByText("1 rows")).toBeInTheDocument();
    // The same path as the Run button: the query is remembered in the history.
    expect(window.localStorage.getItem("clicky-ui:query-browser:run-on-mount:history")).toContain(SEED);
  });

  it("does not run without the prop: the browser waits for Run", async () => {
    const { execute, element } = setup();
    render(element());
    await screen.findByRole("button", { name: "Run" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(execute).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
  });

  it("does not run an empty seeded query unless an empty query is allowed", async () => {
    const empty = setup({ runOnMount: true, initialQuery: "" });
    render(empty.element());
    await screen.findByRole("button", { name: "Run" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(empty.execute).not.toHaveBeenCalled();
  });

  it("runs an empty seeded query with its options when an empty query is allowed", async () => {
    const allowed = setup({ runOnMount: true, initialQuery: "", allowEmptyQuery: true });
    render(allowed.element());
    await waitFor(() => expect(allowed.execute).toHaveBeenCalledExactlyOnceWith({ query: "", options: OPTIONS }));
  });

  it("does not run again on re-render, on unchanged props, or when other props change", async () => {
    const { execute, element } = setup({ runOnMount: true });
    const { rerender } = render(element());
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
    await screen.findByText("1 rows");

    rerender(element());
    rerender(element({ className: "other", title: "Calls" }));
    rerender(element({ allowEmptyQuery: true }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("runs once under StrictMode's double effects", async () => {
    const { execute, element } = setup({ runOnMount: true });
    render(<StrictMode>{element()}</StrictMode>);
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
    await screen.findByText("1 rows");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("leaves a later run token to run on its own, without a second mount run", async () => {
    const { execute, element } = setup({ runOnMount: true, runToken: 1 });
    const { rerender } = render(element());
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(1));
    await screen.findByText("1 rows");

    rerender(element({ runToken: 2 }));
    await waitFor(() => expect(execute).toHaveBeenCalledTimes(2));
    rerender(element({ runToken: 2 }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("does not run after the operator edits the query", async () => {
    const onQueryChange = vi.fn();
    const { execute, element } = setup({ runOnMount: true, initialQuery: "", onQueryChange });
    const { container, rerender } = render(element());
    const content = container.querySelector(".cm-content");
    expect(content).not.toBeNull();
    fireEvent.input(content as Element, { target: { textContent: "SELECT 2" } });
    await waitFor(() => expect(onQueryChange).toHaveBeenCalledWith("SELECT 2"));

    // A seed arriving afterwards replaces the text, but the operator has taken over: nothing runs by itself.
    rerender(element({ initialQuery: SEED }));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(execute).not.toHaveBeenCalled();
  });

  it("runs once the seed arrives when the browser mounted with an empty query", async () => {
    const { execute, element } = setup({ runOnMount: true, initialQuery: "" });
    const { rerender } = render(element());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(execute).not.toHaveBeenCalled();

    rerender(element({ initialQuery: SEED }));
    await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith({ query: SEED, options: OPTIONS }));
  });

  it("shows an error from the first run like any other run", async () => {
    const execute = vi.fn().mockRejectedValue(new QueryBrowserExecutionError("recording is not readable"));
    render(<QueryBrowser id="run-on-mount-error" language="sql" initialQuery={SEED} runOnMount execute={execute} />);

    expect(await screen.findByText("recording is not readable")).toBeInTheDocument();
    expect(execute).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Run" })).toBeEnabled();
  });
});
