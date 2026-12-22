import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { replaceUrl } from "../lib/history-guard";
import { useBrowserRouter } from "../rpc/router";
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

  describe("browser Back", () => {
    // The guard stops the event it refuses, so nothing can wait on it.
    const back = async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 50));
    };
    const openEditor = () => {
      window.history.pushState(null, "", "/listing");
      window.history.pushState(null, "", "/listing/edit");
    };

    // Two routers, as every useRouter subscribes its own: the reader is still
    // asked once.
    const editor = (confirm: () => boolean) =>
      renderHook(
        ({ dirty }) => {
          useUnsavedChangesGuard(dirty, { confirm });
          return [useBrowserRouter().pathname, useBrowserRouter().pathname];
        },
        { initialProps: { dirty: true } },
      );

    it("keeps the editor open when the reader declines to leave", async () => {
      openEditor();
      const confirm = vi.fn(() => false);
      const { result } = editor(confirm);
      await act(back);
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(result.current).toEqual(["/listing/edit", "/listing/edit"]);
      expect(window.location.pathname).toBe("/listing/edit");
    });

    it("puts back the query the page had reached, not the one it was first edited at", async () => {
      openEditor();
      const { result } = editor(() => false);
      act(() => replaceUrl("/listing/edit?tab=columns"));
      await act(back);
      expect(window.location.pathname + window.location.search).toBe("/listing/edit?tab=columns");
      expect(result.current).toEqual(["/listing/edit", "/listing/edit"]);
    });

    it("leaves when the reader agrees, and without asking when nothing changed", async () => {
      openEditor();
      const confirm = vi.fn(() => true);
      const { result, rerender } = editor(confirm);
      await act(back);
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(result.current).toEqual(["/listing", "/listing"]);
      openEditor();
      rerender({ dirty: false });
      await act(back);
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(window.location.pathname).toBe("/listing");
    });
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
