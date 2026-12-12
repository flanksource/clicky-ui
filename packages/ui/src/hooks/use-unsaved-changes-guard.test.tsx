import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useUnsavedChangesGuard } from "./use-unsaved-changes-guard";

function fireBeforeUnload(): BeforeUnloadEvent {
  const event = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent;
  window.dispatchEvent(event);
  return event;
}

describe("useUnsavedChangesGuard", () => {
  afterEach(() => vi.restoreAllMocks());

  it("blocks unload only while dirty", () => {
    const { rerender } = renderHook(({ dirty }) => useUnsavedChangesGuard(dirty), {
      initialProps: { dirty: false },
    });
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
    rerender({ dirty: true });
    expect(fireBeforeUnload().defaultPrevented).toBe(true);
    rerender({ dirty: false });
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });

  it("removes the listener on unmount", () => {
    const { unmount } = renderHook(() => useUnsavedChangesGuard(true));
    unmount();
    expect(fireBeforeUnload().defaultPrevented).toBe(false);
  });

  it("confirmNavigation allows leaving without asking when clean", () => {
    const confirm = vi.fn(() => false);
    const { result } = renderHook(() => useUnsavedChangesGuard(false, { confirm }));
    expect(result.current.confirmNavigation()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it("confirmNavigation asks with the configured message while dirty and returns the answer", () => {
    const confirm = vi.fn<(message: string) => boolean>();
    const { result } = renderHook(() =>
      useUnsavedChangesGuard(true, { message: "Discard the draft?", confirm }),
    );
    confirm.mockReturnValueOnce(false);
    expect(result.current.confirmNavigation()).toBe(false);
    confirm.mockReturnValueOnce(true);
    expect(result.current.confirmNavigation()).toBe(true);
    expect(confirm.mock.calls).toEqual([["Discard the draft?"], ["Discard the draft?"]]);
  });

  it("falls back to window.confirm with a default message", () => {
    const spy = vi.spyOn(window, "confirm").mockReturnValue(true);
    const { result } = renderHook(() => useUnsavedChangesGuard(true));
    expect(result.current.confirmNavigation()).toBe(true);
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("unsaved changes"));
  });
});
