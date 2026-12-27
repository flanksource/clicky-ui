import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { UiCloudDownload } from "../../icons";
import type { DataTableMenuAction } from "../DataTable";
import {
  ClickyExportDialog,
  type ClickyExportFormatOption,
  type ClickyExportScopeOption,
} from "./ClickyExportDialog";

export type UseClickyExportOptions = {
  formats: ClickyExportFormatOption[];
  scopes: ClickyExportScopeOption[];
  onDownload: (request: {
    format: string;
    scope: string | undefined;
  }) => Promise<void> | void;
  /** Menu row label. Defaults to "Export…". */
  label?: string | undefined;
  /** Dialog heading. Defaults to "Export". */
  title?: string | undefined;
  /**
   * Shown while `onDownload` runs. With it the dialog can be closed meanwhile, and opens again if the
   * export then fails.
   */
  pendingContent?: ReactNode;
};

export type UseClickyExportResult = {
  /** "Export…" for the table's overflow menu; absent with nothing to export. */
  action: DataTableMenuAction | undefined;
  /** Render alongside the table — the dialog the action opens. */
  dialog: ReactNode;
};

/**
 * useClickyExport puts a single "Export…" row in a table's overflow menu.
 *
 * One row rather than one per format-and-range: the choice belongs in a dialog
 * that has room to say what each range costs, and a menu whose formats outnumber
 * everything else in it is a menu whose other entries never get found.
 */
export function useClickyExport({
  formats,
  scopes,
  onDownload,
  label = "Export…",
  title,
  pendingContent,
}: UseClickyExportOptions): UseClickyExportResult {
  const [open, setOpen] = useState(false);
  // An export still running, or whose failure is not read yet, keeps its dialog
  // when the result behind it leaves nothing to export.
  const running = useRef(false);
  const [held, setHeld] = useState(false);
  const close = useCallback(() => {
    setOpen(false);
    if (!running.current) setHeld(false);
  }, []);
  const available = formats.length > 0;
  const action = useMemo<DataTableMenuAction | undefined>(
    () =>
      available
        ? {
            id: "export",
            label,
            icon: UiCloudDownload,
            section: "",
            onSelect: () => setOpen(true),
          }
        : undefined,
    [available, label],
  );

  if (!available && !held) return { action: undefined, dialog: null };

  return {
    action,
    dialog: (
      <ClickyExportDialog
        open={open}
        onClose={close}
        formats={formats}
        scopes={scopes}
        onDownload={async (request) => {
          running.current = true;
          setHeld(true);
          try {
            await onDownload(request);
          } catch (cause) {
            setOpen(true);
            throw cause;
          } finally {
            running.current = false;
          }
        }}
        {...(pendingContent ? { pendingContent, allowCloseWhilePending: true } : {})}
        {...(title ? { title } : {})}
      />
    ),
  };
}
