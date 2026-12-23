import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/utils";
import { Icon } from "../data/Icon";
import { Button } from "../components/button";
import {
  UiArrowLeft,
  UiClose,
  UiFullscreen,
  UiFullscreenFilled,
} from "../icons";
import { mediaMatches } from "../hooks/use-media-query";
import { belowBreakpoint } from "../lib/breakpoints";
import { useEscapeLayer, useModalStack } from "./modalStack";
import { zIndex } from "./zIndex";

export type ModalSize = "sm" | "md" | "lg" | "xl" | "2xl" | "full";

/** Copy for the discard-confirmation prompt shown before a guarded close. */
export type ConfirmCloseOptions = {
  /** Heading of the confirmation prompt. */
  title?: ReactNode;
  /** Body explaining what is lost on close. */
  message?: ReactNode;
  /** Label of the button that proceeds with closing. */
  confirmLabel?: string;
  /** Label of the button that dismisses the prompt and keeps the modal open. */
  cancelLabel?: string;
};

export type ModalProps = {
  /** Controls whether the modal is mounted. */
  open: boolean;
  /** Suspend the overlay while its hosted form submits in the background. */
  minimized?: boolean;
  /** Called when the modal requests to close. */
  onClose: () => void;
  /**
   * Guard every close path (close button, Escape, backdrop) behind a discard
   * confirmation. `true` uses the default copy; pass options to customise it.
   * `onClose` only fires once the user confirms. Set this while the modal holds
   * unsaved edits and clear it (or pass `false`) once there is nothing to lose.
   */
  confirmClose?: boolean | ConfirmCloseOptions;
  /**
   * Header title. Also names the dialog unless `aria-label` is set: a string
   * title as is, a rich title by its rendered text.
   */
  title?: ReactNode;
  /** Accessible dialog name, for a title whose text does not name it. */
  "aria-label"?: string;
  /**
   * Secondary header content rendered on its own row directly beneath the title.
   * The title stays a single row alongside the expand/close buttons, so a tall
   * subtitle (e.g. a tab switcher) never pushes those buttons down.
   */
  subtitle?: ReactNode;
  /** Width/height preset for the dialog. */
  size?: ModalSize;
  /** Close when the backdrop is clicked. Off by default; close via Escape or the close button. */
  closeOnBackdrop?: boolean;
  /** Close when Escape is pressed. */
  closeOnEsc?: boolean;
  /** Hide the close button. */
  hideClose?: boolean;
  /** Show an expand/restore button. */
  expandable?: boolean;
  /** Classes applied to the dialog panel. */
  className?: string;
  /** Extra header content rendered before the expand/close buttons. */
  headerSlot?: ReactNode;
  /** Footer content pinned below the scrollable body. */
  footer?: ReactNode;
  /** Submission error shown above the footer and announced when the dialog opens. */
  error?: ReactNode;
  /**
   * Whether the body scrolls its overflow. Default `true`. Set `false` when the
   * body owns a single fill-height child that scrolls internally (e.g. a
   * DataTable with a sticky header): the body becomes a non-scrolling flex
   * column, so only that child's own scroll region moves.
   */
  scrollBody?: boolean;
  /** Modal body content. */
  children: ReactNode;
};

const sizeClass: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-2xl",
  xl: "max-w-4xl",
  "2xl": "max-w-6xl",
  full: "max-w-[95vw]",
};

const DEFAULT_CONFIRM: Required<ConfirmCloseOptions> = {
  title: "Discard changes?",
  message: "You have unsaved changes. Closing now will discard them.",
  confirmLabel: "Discard",
  cancelLabel: "Keep editing",
};

const MOBILE_QUERY = belowBreakpoint("sm");
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const MOBILE_TRANSITION_MS = 200;
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function visibleFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((element) => {
    const style = window.getComputedStyle(element);
    return (
      !element.hidden &&
      style.display !== "none" &&
      style.visibility !== "hidden"
    );
  });
}

/** The enclosing modal's header mount: undefined outside a modal, null until the header is in the DOM. */
const ModalHeaderSlotContext = createContext<HTMLElement | null | undefined>(undefined);

/**
 * Places controls owned by the modal's body into the modal's header, before the
 * expand/close buttons, so body state can drive a header control without being
 * lifted to whoever opened the modal. Outside a modal it renders in place.
 */
export function ModalHeaderActions({ children }: { children: ReactNode }) {
  const slot = useContext(ModalHeaderSlotContext);
  if (slot === undefined) return <div className="flex items-center justify-end gap-density-2">{children}</div>;
  return slot && createPortal(children, slot);
}

export function Modal({
  open,
  minimized = false,
  onClose,
  confirmClose = false,
  title,
  "aria-label": ariaLabel,
  subtitle,
  size = "md",
  closeOnBackdrop = false,
  closeOnEsc = true,
  hideClose = false,
  expandable = true,
  className,
  headerSlot,
  footer,
  error,
  scrollBody = true,
  children,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [titleText, setTitleText] = useState<string>();
  const [headerActions, setHeaderActions] = useState<HTMLElement | null>(null);
  // A rich title has no string to name the dialog by, so name it by the text
  // the title rendered. Portaled dialogs are only commentable when named.
  // The effect runs after every commit, so it only sets state when the text
  // changed: an unconditional set re-renders each commit and loops under React 19.
  useLayoutEffect(() => {
    const text = titleRef.current?.textContent?.replace(/\s+/g, " ").trim() || undefined;
    if (text !== titleText) setTitleText(text);
  });
  const closeTimerRef = useRef<number | undefined>(undefined);
  const openFrameRef = useRef<number | undefined>(undefined);
  const [present, setPresent] = useState(open);
  const [mobileVisible, setMobileVisible] = useState(false);
  const visible = present && !minimized;
  const active = open && visible;
  const { depth } = useModalStack(visible);
  const [expanded, setExpanded] = useState(false);
  // When confirmClose is active, a close request opens this prompt instead of
  // closing outright; onClose only fires once the user confirms the discard.
  const [confirming, setConfirming] = useState(false);

  // requestClose is the single entry point for every close affordance. With the
  // guard on, it surfaces the confirmation; otherwise it closes immediately.
  const requestClose = () => {
    if (confirmClose) setConfirming(true);
    else onClose();
  };

  useEffect(() => {
    window.clearTimeout(closeTimerRef.current);
    window.cancelAnimationFrame(openFrameRef.current ?? 0);
    // Both false where the environment cannot be asked, which lands on the
    // desktop path: mount and unmount immediately, no deferred unmount to wait
    // on. That is the right answer under SSR and in a consumer's jsdom suite.
    const animateMobile =
      mediaMatches(MOBILE_QUERY) && !mediaMatches(REDUCED_MOTION_QUERY);

    if (open) {
      setPresent(true);
      if (animateMobile) {
        setMobileVisible(false);
        openFrameRef.current = window.requestAnimationFrame(() => {
          setMobileVisible(true);
        });
      } else {
        setMobileVisible(true);
      }
    } else if (animateMobile) {
      setMobileVisible(false);
      closeTimerRef.current = window.setTimeout(
        () => setPresent(false),
        MOBILE_TRANSITION_MS,
      );
    } else {
      setMobileVisible(false);
      setPresent(false);
    }

    return () => {
      window.clearTimeout(closeTimerRef.current);
      window.cancelAnimationFrame(openFrameRef.current ?? 0);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setExpanded(false);
      setConfirming(false);
    }
  }, [open]);

  // A close guard that disappears mid-prompt (changes saved/reverted) should
  // not leave a stale confirmation dialog up.
  useEffect(() => {
    if (!confirmClose) setConfirming(false);
  }, [confirmClose]);

  useEscapeLayer(visible, () => {
    if (!open || !closeOnEsc) return;
    // While the prompt is up, Escape dismisses the prompt rather than the modal.
    if (confirming) setConfirming(false);
    else requestClose();
  });

  useLayoutEffect(() => {
    if (!active) return;
    const previous = document.activeElement;
    dialogRef.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [active]);

  if (!visible) return null;

  const overlay = (
    <div
      className={cn(
        "fixed inset-0 flex items-center justify-center p-density-2 sm:p-density-4 max-sm:items-stretch max-sm:justify-end max-sm:p-0 max-sm:!bg-transparent",
        // Nested modals dim less so the dialog they opened over stays visible.
        depth === 0 ? "bg-black/40" : "bg-black/20",
      )}
      // Sits in the modal band of the centralized z-index scale; +depth keeps
      // nested modals above their parent. Floating content (dropdowns, tooltips)
      // computes its z relative to this via useFloatingZIndex so it clears the
      // modal instead of rendering behind it.
      style={{ zIndex: zIndex.modal + depth * zIndex.modalStep }}
      onClick={closeOnBackdrop ? requestClose : undefined}
      role="presentation"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel ?? (typeof title === "string" ? title : titleText)}
        data-state={mobileVisible ? "open" : "closed"}
        className={cn(
          "relative flex w-full flex-col overflow-hidden rounded-lg border border-border bg-background shadow-xl",
          "max-sm:!h-dvh max-sm:!max-h-dvh max-sm:!max-w-none max-sm:!rounded-none max-sm:!border-0 max-sm:shadow-none",
          "max-sm:transition-transform max-sm:duration-200 max-sm:ease-out max-sm:motion-reduce:transition-none",
          "max-sm:data-[state=closed]:translate-x-full max-sm:data-[state=open]:translate-x-0",
          expanded ? sizeClass.full : sizeClass[size],
          className,
        )}
        // Inline maxHeight (not an arbitrary Tailwind class) so the panel stays
        // viewport-bounded even when a consumer's Tailwind build can't generate
        // the dvh utility — e.g. www aliases clicky-ui to source but scans the
        // published dist. When expanded, fill the viewport.
        style={{
          maxHeight: "calc(100dvh - 2rem)",
          ...(expanded ? { height: "calc(100dvh - 2rem)" } : {}),
        }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key !== "Tab") return;
          const scope = confirming
            ? dialogRef.current?.querySelector<HTMLElement>(
                "[role='alertdialog']",
              )
            : dialogRef.current;
          if (!scope) return;
          const focusable = visibleFocusableElements(scope);
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (!first || !last) {
            event.preventDefault();
            scope.focus();
          } else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        {(title || subtitle || headerSlot || expandable || !hideClose) && (
          <div className="shrink-0 px-density-4 py-density-3 border-b border-border max-sm:min-h-14 max-sm:bg-background">
            <div className="flex items-center gap-density-2">
              {!hideClose && (
                <Button
                  type="button"
                  onClick={requestClose}
                  variant="ghost"
                  size="icon"
                  aria-label="Back"
                  className="-ml-2 text-foreground sm:hidden"
                >
                  <Icon icon={UiArrowLeft} />
                </Button>
              )}
              {title ? (
                <h2 ref={titleRef} className="text-sm font-semibold flex-1 max-sm:text-base max-sm:leading-6">
                  {title}
                </h2>
              ) : (
                <span className="flex-1" />
              )}
              {headerSlot}
              <div ref={setHeaderActions} className="flex items-center gap-density-2 empty:hidden" />
              {expandable && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={
                    expanded ? "Restore size" : "Expand to fullscreen"
                  }
                  className="text-muted-foreground hover:text-foreground max-sm:hidden"
                >
                  <Icon icon={expanded ? UiFullscreenFilled : UiFullscreen} />
                </button>
              )}
              {!hideClose && (
                <button
                  type="button"
                  onClick={requestClose}
                  aria-label="Close"
                  className="text-muted-foreground hover:text-foreground max-sm:hidden"
                >
                  <Icon icon={UiClose} />
                </button>
              )}
            </div>
            {subtitle ? <div className="mt-density-2">{subtitle}</div> : null}
          </div>
        )}
        <div
          data-slot="modal-body"
          className={cn(
            "min-h-0 flex-1 px-density-4 py-density-3 max-sm:py-density-4",
            scrollBody ? "overflow-auto" : "flex flex-col overflow-hidden",
          )}
        >
          <ModalHeaderSlotContext.Provider value={headerActions}>{children}</ModalHeaderSlotContext.Provider>
        </div>
        {error != null && error !== false && error !== "" && (
          <div
            role="alert"
            data-slot="modal-error"
            className="mx-density-4 mb-density-3 max-h-32 shrink-0 overflow-auto rounded-md border border-destructive/40 bg-destructive/5 px-density-3 py-density-2 text-sm wrap-break-word text-destructive"
          >
            {error}
          </div>
        )}
        {footer && (
          <div
            data-slot="modal-footer"
            className="shrink-0 px-density-4 py-density-3 border-t border-border max-sm:py-density-4"
          >
            {footer}
          </div>
        )}
        {confirming && (
          <ConfirmClosePrompt
            options={
              confirmClose === true
                ? DEFAULT_CONFIRM
                : { ...DEFAULT_CONFIRM, ...confirmClose }
            }
            onConfirm={() => {
              setConfirming(false);
              onClose();
            }}
            onCancel={() => setConfirming(false)}
          />
        )}
      </div>
    </div>
  );

  // Render into document.body so the fixed-position overlay escapes any ancestor
  // transform/overflow (e.g. a dropdown menu positioned via a CSS transform),
  // which would otherwise trap position:fixed inside that ancestor's box and clip
  // the modal to it.
  return typeof document !== "undefined"
    ? createPortal(overlay, document.body)
    : null;
}

function ConfirmClosePrompt({
  options,
  onConfirm,
  onCancel,
}: {
  options: Required<ConfirmCloseOptions>;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div
      className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-background/80 p-density-4 max-sm:rounded-none"
      role="alertdialog"
      aria-modal="true"
      aria-label={
        typeof options.title === "string" ? options.title : "Confirm close"
      }
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-sm rounded-lg border border-border bg-background p-density-4 shadow-xl">
        <h3 className="text-sm font-semibold">{options.title}</h3>
        <p className="mt-density-2 text-sm text-muted-foreground">
          {options.message}
        </p>
        <div className="mt-density-4 flex justify-end gap-density-2">
          <Button variant="ghost" size="sm" onClick={onCancel}>
            {options.cancelLabel}
          </Button>
          <Button variant="destructive" size="sm" onClick={onConfirm}>
            {options.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
