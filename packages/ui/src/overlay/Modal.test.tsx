import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, fireEvent } from "@testing-library/react";
import { Profiler, useState } from "react";
import { Modal, ModalHeaderActions } from "./Modal";

function getDialog() {
  return screen.getByRole("dialog");
}

function mockMotionPreferences({
  mobile,
  reduced,
}: {
  mobile: boolean;
  reduced: boolean;
}) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query === "(max-width: 639px)" ? mobile : reduced,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Modal", () => {
  describe("accessible name", () => {
    const richTitle = (
      <span>
        <svg aria-hidden />
        New <b>Postgres</b> connection
      </span>
    );

    it.each([
      { case: "a string title", props: { title: "Detail" }, name: "Detail" },
      { case: "the text of a rich title", props: { title: richTitle }, name: "New Postgres connection" },
      { case: "an explicit aria-label over the title", props: { title: richTitle, "aria-label": "Create connection" }, name: "Create connection" },
    ])("is named from $case", ({ props, name }) => {
      render(
        <Modal open onClose={() => {}} {...props}>
          <p>body</p>
        </Modal>,
      );
      expect(getDialog()).toHaveAttribute("aria-label", name);
    });

    it("follows a rich title whose text changes", () => {
      const { rerender } = render(
        <Modal open onClose={() => {}} title={<span>New <b>Postgres</b> connection</span>}>
          <p>body</p>
        </Modal>,
      );
      rerender(
        <Modal open onClose={() => {}} title={<span>New <b>Redis</b> connection</span>}>
          <p>body</p>
        </Modal>,
      );
      expect(getDialog()).toHaveAttribute("aria-label", "New Redis connection");
    });

    it.each([
      { case: "closed", open: false },
      { case: "open", open: true },
    ])("commits once per parent render while $case, so naming never feeds back into a render loop", ({ open }) => {
      const parentRenders = 4;
      const commits: number[] = [];
      function Host({ tick }: { tick: number }) {
        return (
          <Profiler id="modal" onRender={() => commits.push(tick)}>
            <Modal open={open} onClose={() => {}} title={<span>Palette</span>}>
              <p>body</p>
            </Modal>
          </Profiler>
        );
      }
      const { rerender } = render(<Host tick={0} />);
      commits.length = 0;
      for (let tick = 1; tick <= parentRenders; tick++) rerender(<Host tick={tick} />);
      expect(commits).toEqual(Array.from({ length: parentRenders }, (_, index) => index + 1));
    });
  });

  it("renders the expand toggle by default and starts at the configured size", () => {
    render(
      <Modal open onClose={() => {}} size="lg" title="Detail">
        <p>body</p>
      </Modal>,
    );
    expect(
      screen.getByRole("button", { name: "Expand to fullscreen" }),
    ).toBeInTheDocument();
    expect(getDialog().className).toMatch(/max-w-2xl/);
  });

  it("renders as full-page navigation on mobile while preserving body scrolling", () => {
    render(
      <Modal
        open
        onClose={() => {}}
        size="lg"
        title="Detail"
        footer={<button>Save</button>}
      >
        <p>body</p>
      </Modal>,
    );

    const overlay = getDialog().closest("[role='presentation']") as HTMLElement;
    expect(overlay).toHaveClass(
      "max-sm:p-0",
      "max-sm:items-stretch",
      "max-sm:!bg-transparent",
    );
    expect(getDialog()).toHaveClass(
      "w-full",
      "overflow-hidden",
      "max-sm:!h-dvh",
      "max-sm:!max-h-dvh",
      "max-sm:!max-w-none",
      "max-sm:!rounded-none",
      "max-sm:!border-0",
      "max-sm:shadow-none",
    );
    expect(
      screen.getByRole("button", { name: "Expand to fullscreen" }),
    ).toHaveClass("max-sm:hidden");
    expect(screen.getByRole("button", { name: "Back" })).toHaveClass(
      "sm:hidden",
    );
    expect(screen.getByRole("button", { name: "Close" })).toHaveClass(
      "max-sm:hidden",
    );
    expect(screen.getByRole("heading", { name: "Detail" })).toHaveClass(
      "max-sm:text-base",
    );
    expect(document.querySelector("[data-slot='modal-body']")).toHaveClass(
      "min-h-0",
    );
    expect(document.querySelector("[data-slot='modal-footer']")).toHaveClass(
      "shrink-0",
    );
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("keeps a mobile dialog mounted for its 200ms exit transition", () => {
    vi.useFakeTimers();
    mockMotionPreferences({ mobile: true, reduced: false });
    const { rerender } = render(
      <Modal open onClose={() => {}} title="Detail">
        <p>body</p>
      </Modal>,
    );

    act(() => vi.advanceTimersByTime(20));
    expect(getDialog()).toHaveAttribute("data-state", "open");

    rerender(
      <Modal open={false} onClose={() => {}} title="Detail">
        <p>body</p>
      </Modal>,
    );
    expect(getDialog()).toHaveAttribute("data-state", "closed");

    act(() => vi.advanceTimersByTime(199));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("contains Tab focus within the dialog", () => {
    render(
      <Modal
        open
        onClose={() => {}}
        hideClose
        expandable={false}
        title="Detail"
      >
        <button type="button">First</button>
        <button type="button">Last</button>
      </Modal>,
    );

    const first = screen.getByRole("button", { name: "First" });
    const last = screen.getByRole("button", { name: "Last" });
    first.focus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(first).toHaveFocus();
  });

  it("unmounts immediately when reduced motion is requested", () => {
    mockMotionPreferences({ mobile: true, reduced: true });
    const { rerender } = render(
      <Modal open onClose={() => {}} title="Detail">
        <p>body</p>
      </Modal>,
    );

    rerender(
      <Modal open={false} onClose={() => {}} title="Detail">
        <p>body</p>
      </Modal>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("scrolls the body by default but lets a child own the scroll when scrollBody is false", () => {
    const { rerender } = render(
      <Modal open onClose={() => {}} title="Detail">
        <p>body</p>
      </Modal>,
    );
    const body = () =>
      document.querySelector("[data-slot='modal-body']") as HTMLElement;
    expect(body().className).toContain("overflow-auto");
    expect(body().className).not.toContain("overflow-hidden");

    rerender(
      <Modal open onClose={() => {}} title="Detail" scrollBody={false}>
        <p>body</p>
      </Modal>,
    );
    // The body no longer scrolls itself; it becomes a non-scrolling flex column
    // so a fill-height child (e.g. a DataTable) owns the scroll.
    expect(body().className).toContain("overflow-hidden");
    expect(body().className).not.toContain("overflow-auto");
    expect(body().className).toContain("flex");
    expect(body().className).toContain("flex-col");
    expect(body().className).toContain("min-h-0");
  });

  it("renders a subtitle beneath the title without displacing the close button", () => {
    render(
      <Modal
        open
        onClose={() => {}}
        title="Detail"
        subtitle={<nav>tab switcher</nav>}
      >
        <p>body</p>
      </Modal>,
    );
    // The subtitle content renders, and the close button is still present on the
    // title row (the subtitle sits on its own row, so it can't push it down).
    expect(screen.getByText("tab switcher")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("toggles between the configured size and fullscreen when clicked", () => {
    render(
      <Modal open onClose={() => {}} size="lg" title="Detail">
        <p>body</p>
      </Modal>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Expand to fullscreen" }),
    );
    expect(getDialog().className).toMatch(/max-w-\[95vw\]/);
    expect(getDialog().className).not.toMatch(/max-w-2xl/);

    fireEvent.click(screen.getByRole("button", { name: "Restore size" }));
    expect(getDialog().className).toMatch(/max-w-2xl/);
    expect(getDialog().className).not.toMatch(/max-w-\[95vw\]/);
  });

  it("shows controls its body places in the header, and renders them in place outside a modal", () => {
    function Body() {
      const [on, setOn] = useState(false);
      return (
        <>
          <ModalHeaderActions><button type="button" onClick={() => setOn(!on)}>Toggle</button></ModalHeaderActions>
          <p>{on ? "on" : "off"}</p>
        </>
      );
    }
    const { rerender } = render(<Modal open onClose={vi.fn()} title="Details"><Body /></Modal>);
    const toggle = screen.getByRole("button", { name: "Toggle" });
    expect(document.querySelector("[data-slot=modal-body]")).not.toContainElement(toggle);
    expect(screen.getByRole("dialog", { name: "Details" })).toContainElement(toggle);
    fireEvent.click(toggle);
    expect(screen.getByText("on")).toBeInTheDocument();

    rerender(<Body />);
    expect(screen.getByRole("button", { name: "Toggle" })).toBeInTheDocument();
  });

  it("hides the toggle when expandable is false", () => {
    render(
      <Modal
        open
        onClose={() => {}}
        size="lg"
        title="Detail"
        expandable={false}
      >
        <p>body</p>
      </Modal>,
    );
    expect(
      screen.queryByRole("button", { name: "Expand to fullscreen" }),
    ).not.toBeInTheDocument();
  });

  it("portals the overlay to document.body so it escapes a transformed ancestor", () => {
    // A CSS transform on an ancestor makes a descendant's position:fixed resolve
    // against that ancestor, which would clip the modal. Portaling to document.body
    // is what prevents that — assert the overlay is a direct child of the body, not
    // of the transformed wrapper it was declared in.
    render(
      <div style={{ transform: "translateX(0)" }} data-testid="wrapper">
        <Modal open onClose={() => {}} title="Detail">
          <p>body</p>
        </Modal>
      </div>,
    );
    const overlay = getDialog().closest("[role='presentation']") as HTMLElement;
    expect(overlay.parentElement).toBe(document.body);
    expect(screen.getByTestId("wrapper")).not.toContainElement(overlay);
  });

  describe("confirmClose", () => {
    function ConfirmHarness({ confirmClose }: { confirmClose: boolean }) {
      const [open, setOpen] = useState(true);
      return (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          confirmClose={confirmClose}
          title="Edit"
        >
          <p>body</p>
        </Modal>
      );
    }

    it("closes immediately when the guard is off", () => {
      const onClose = vi.fn();
      render(
        <Modal open onClose={onClose} confirmClose={false} title="Edit">
          <p>body</p>
        </Modal>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });

    it("prompts instead of closing, and only closes once discard is confirmed", () => {
      render(<ConfirmHarness confirmClose />);
      fireEvent.click(screen.getByRole("button", { name: "Close" }));

      // The modal is still mounted; a confirmation prompt is shown instead.
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
      expect(screen.getByRole("dialog")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Discard" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("keeps the modal open when the prompt is cancelled", () => {
      render(<ConfirmHarness confirmClose />);
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("routes Escape and backdrop clicks through the guard", () => {
      const onClose = vi.fn();
      render(
        <Modal open onClose={onClose} confirmClose title="Edit">
          <p>body</p>
        </Modal>,
      );

      fireEvent.keyDown(document, { key: "Escape" });
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();

      // A second Escape dismisses the prompt rather than the modal.
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("renders custom confirmation copy", () => {
      render(
        <Modal
          open
          onClose={() => {}}
          confirmClose={{ title: "Leave wizard?", confirmLabel: "Leave" }}
          title="Edit"
        >
          <p>body</p>
        </Modal>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(screen.getByText("Leave wizard?")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Leave" })).toBeInTheDocument();
    });
  });

  it("does not close on backdrop click by default", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Detail">
        <p>body</p>
      </Modal>,
    );
    // The backdrop is the presentation wrapper around the dialog.
    fireEvent.click(getDialog().parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("still closes on backdrop click when opted in", () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} closeOnBackdrop title="Detail">
        <p>body</p>
      </Modal>,
    );
    fireEvent.click(getDialog().parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe("nesting", () => {
    function NestedHarness() {
      const [outer, setOuter] = useState(true);
      const [inner, setInner] = useState(true);
      return (
        <>
          <Modal open={outer} onClose={() => setOuter(false)} title="Outer">
            <p>outer body</p>
          </Modal>
          <Modal open={inner} onClose={() => setInner(false)} title="Inner">
            <p>inner body</p>
          </Modal>
        </>
      );
    }

    it("keeps the underlying modal mounted when a second opens on top", () => {
      render(<NestedHarness />);
      expect(screen.getByText("outer body")).toBeInTheDocument();
      expect(screen.getByText("inner body")).toBeInTheDocument();
    });

    it("Escape closes only the topmost modal, one layer at a time", () => {
      render(<NestedHarness />);

      fireEvent.keyDown(document, { key: "Escape" });
      // Inner closed, outer still open.
      expect(screen.queryByText("inner body")).not.toBeInTheDocument();
      expect(screen.getByText("outer body")).toBeInTheDocument();

      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.queryByText("outer body")).not.toBeInTheDocument();
    });

    it("keeps Escape on an exiting mobile child until its transition completes", () => {
      vi.useFakeTimers();
      mockMotionPreferences({ mobile: true, reduced: false });
      render(<NestedHarness />);
      act(() => vi.advanceTimersByTime(20));

      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.getByText("inner body")).toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(screen.getByText("outer body")).toBeInTheDocument();

      act(() => vi.advanceTimersByTime(200));
      fireEvent.keyDown(document, { key: "Escape" });
      expect(
        screen.getByText("outer body").closest("[role='dialog']"),
      ).toHaveAttribute("data-state", "closed");
      act(() => vi.advanceTimersByTime(200));
      expect(screen.queryByText("outer body")).not.toBeInTheDocument();
    });

    it("renders the topmost modal above the one beneath it", () => {
      render(<NestedHarness />);
      const zIndex = (text: string) => {
        const backdrop = screen
          .getByText(text)
          .closest("[role='presentation']") as HTMLElement;
        return Number(backdrop.style.zIndex);
      };
      expect(zIndex("inner body")).toBeGreaterThan(zIndex("outer body"));
    });
  });

  it("resets to the configured size after the modal is closed and reopened", () => {
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button onClick={() => setOpen(true)}>reopen</button>
          <Modal
            open={open}
            onClose={() => setOpen(false)}
            size="lg"
            title="Detail"
          >
            <p>body</p>
          </Modal>
        </>
      );
    }
    render(<Harness />);

    fireEvent.click(
      screen.getByRole("button", { name: "Expand to fullscreen" }),
    );
    expect(getDialog().className).toMatch(/max-w-\[95vw\]/);

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "reopen" }));

    expect(getDialog().className).toMatch(/max-w-2xl/);
    expect(
      screen.getByRole("button", { name: "Expand to fullscreen" }),
    ).toBeInTheDocument();
  });
});
