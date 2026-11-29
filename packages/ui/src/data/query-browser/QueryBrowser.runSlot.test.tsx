import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryBrowser } from "./QueryBrowser";

const query = "SELECT 1";

describe("QueryBrowser runSlot", () => {
  beforeEach(() => window.localStorage.clear());

  function setup(runSlot: HTMLElement | null | undefined) {
    const execute = vi.fn().mockResolvedValue({ rows: [{ answer: 1 }] });
    const element = (slot: HTMLElement | null | undefined) => (
      <QueryBrowser
        id="run-slot"
        initialQuery={query}
        language="sql"
        execute={execute}
        runSlot={slot}
      />
    );
    const view = render(element(runSlot));
    return { execute, view, element };
  }

  it("renders Run inside the host slot instead of the query header, and runs the editor query from there", async () => {
    const slot = document.body.appendChild(document.createElement("div"));
    const { execute, view } = setup(slot);

    const run = within(slot).getByRole("button", { name: "Run" });
    expect(view.container).not.toContainElement(run);
    expect(within(view.container).queryByRole("button", { name: "Run" })).toBeNull();

    fireEvent.click(run);
    await waitFor(() => expect(execute).toHaveBeenCalledWith({ query, options: {} }));
    slot.remove();
  });

  it("renders no Run button while the host slot has not mounted yet", () => {
    setup(null);
    expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
  });

  it("keeps Run in the query header when the host gives no slot", () => {
    const { view } = setup(undefined);
    expect(within(view.container).getByRole("button", { name: "Run" })).toBeInTheDocument();
  });
});
