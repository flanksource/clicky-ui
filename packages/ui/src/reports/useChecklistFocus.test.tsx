import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChecklistFocus, type ChecklistFocusOptions } from "./useChecklistFocus";

type Handle = { request: () => void };

function Checklist({
  trigger,
  handle,
  pressed = false,
  options,
}: {
  trigger: number;
  handle: Handle;
  pressed?: boolean;
  options?: Partial<ChecklistFocusOptions>;
}) {
  const { containerRef, requestFocus } = useChecklistFocus<HTMLDivElement>({ trigger, ...options });
  handle.request = requestFocus;
  return (
    <div ref={containerRef}>
      <div className="report-sheet">
        <header data-testid="done">
          <span className="verdict">
            <button aria-pressed="true">done</button>
          </span>
        </header>
        <header data-testid="next">
          <span className="verdict">
            <button aria-pressed={pressed}>next</button>
          </span>
        </header>
      </div>
    </div>
  );
}

function setRects(sheetTop: number, headerTop: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const top = this.classList.contains("report-sheet") ? sheetTop : this.tagName === "HEADER" ? headerTop : 0;
    return { top } as DOMRect;
  });
}

describe("useChecklistFocus", () => {
  const scrollIntoView = vi.fn();
  beforeEach(() => {
    scrollIntoView.mockReset();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    setRects(100, 340);
  });
  afterEach(() => vi.restoreAllMocks());

  it("does nothing when focus was not requested", () => {
    const handle: Handle = { request: () => {} };
    const { rerender } = render(<Checklist trigger={0} handle={handle} />);
    rerender(<Checklist trigger={1} handle={handle} />);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("aligns the next unresolved header at the top, records its offset and focuses without scrolling", () => {
    const handle: Handle = { request: () => {} };
    const { rerender, getByTestId } = render(<Checklist trigger={0} handle={handle} />);
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    act(() => handle.request());
    rerender(<Checklist trigger={1} handle={handle} />);

    const next = getByTestId("next");
    expect(next.closest<HTMLElement>(".report-sheet")!.style.getPropertyValue("--step-offset")).toBe("240px");
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(focus.mock.contexts[0]).toBe(next.querySelector("button"));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });
    expect(scrollIntoView.mock.contexts[0]).toBe(next);
  });

  it("handles a request once", () => {
    const handle: Handle = { request: () => {} };
    const { rerender } = render(<Checklist trigger={0} handle={handle} />);
    act(() => handle.request());
    rerender(<Checklist trigger={1} handle={handle} />);
    rerender(<Checklist trigger={2} handle={handle} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("clears the request and leaves the page alone when nothing is left to do", () => {
    const handle: Handle = { request: () => {} };
    const { rerender } = render(<Checklist trigger={0} handle={handle} pressed />);
    act(() => handle.request());
    rerender(<Checklist trigger={1} handle={handle} pressed />);
    expect(scrollIntoView).not.toHaveBeenCalled();
    rerender(<Checklist trigger={2} handle={handle} />);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("accepts caller selectors and offset property", () => {
    const handle: Handle = { request: () => {} };
    const { rerender, getByTestId } = render(
      <Checklist
        trigger={0}
        handle={handle}
        options={{ nextSelector: "header button", offsetProperty: "--offset" }}
      />,
    );
    act(() => handle.request());
    rerender(
      <Checklist
        trigger={1}
        handle={handle}
        options={{ nextSelector: "header button", offsetProperty: "--offset" }}
      />,
    );
    expect(getByTestId("done").closest<HTMLElement>(".report-sheet")!.style.getPropertyValue("--offset")).toBe(
      "240px",
    );
  });
});
