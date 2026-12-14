import { useLayoutEffect, useRef, useState, type UIEvent } from "react";
import type { ClickyRow, ClickyColumn } from "../data/Clicky";
import {
  withDocument,
  documentOf,
  findFirstTable,
  mapFirstTable,
} from "./executionPages";
import type { ExecutionResponse } from "./types";

export type RecordedStream = { generation: string; through: number };

// Freeze the history query at the same high water mark the live reader starts after.
export function useRecordedWindow(
  stream: RecordedStream | undefined,
  filters: Record<string, string>,
  following: boolean,
) {
  const key = JSON.stringify([stream?.generation, filters, following]);
  const [window, setWindow] = useState({ key, through: stream?.through });
  if (window.key !== key) setWindow({ key, through: stream?.through });
  const through = window.through;
  return {
    through,
    filters:
      through === undefined ? filters : { ...filters, toSeq: String(through) },
    reset: (next: number) => setWindow({ key, through: next }),
  };
}

export function useRecordedPresentation({
  key,
  enabled,
  sorted,
  rows,
  raw,
  dropped,
  through,
  reset,
}: {
  key: string;
  enabled: boolean;
  sorted: boolean;
  rows: ClickyRow[];
  raw: Record<string, unknown>[];
  dropped: number;
  through: number | undefined;
  reset: (next: number) => void;
}) {
  const [hold, setHold] = useState<{
    key: string;
    paused: boolean;
    rows: ClickyRow[];
    through: number;
  } | null>(null);
  if (hold && hold.key !== key) setHold(null);
  const current = hold?.key === key ? hold : null;
  const newest = Number(raw.at(-1)?.seq ?? through);
  const needsReload = sorted || dropped > 0;
  const visible =
    !enabled || (needsReload && !current) ? [] : (current?.rows ?? rows);
  const boundary = !enabled
    ? through
    : (current?.through ?? (needsReload ? through : newest));
  const pending = enabled ? dropped + rows.length - visible.length : 0;
  // If the tail evicts events, keep the last contiguous view until the reader
  // requests a fresh cursor walk. Never show a gap between history and live rows.
  const lastView = useRef<typeof hold>(null);
  useLayoutEffect(() => {
    if (!enabled || current || sorted) return;
    if (!dropped) {
      lastView.current = { key, paused: false, rows, through: newest };
    } else if (lastView.current?.key === key) {
      setHold(lastView.current);
    }
  }, [enabled, current, sorted, dropped, key, rows, newest]);

  function freeze(paused: boolean) {
    if (boundary !== undefined) {
      setHold({ key, paused, rows: visible, through: boundary });
    }
  }
  function reveal() {
    if (needsReload && Number.isFinite(newest)) reset(newest);
    setHold(null);
  }
  function scroll(e: UIEvent<HTMLDivElement>) {
    const target = e.target;
    if (
      !(target instanceof HTMLElement) ||
      !target.querySelector("tbody") ||
      target.scrollHeight <= target.clientHeight
    )
      return;
    if (target.scrollTop > 4 && !current) freeze(false);
    if (target.scrollTop <= 4 && current && !current.paused && !pending) setHold(null);
  }
  return {
    visible,
    boundary,
    pending,
    paused: !!current?.paused,
    scroll,
    reveal,
    pause: () => freeze(true),
  };
}

export function loadedRows(response: ExecutionResponse | null) {
  const doc = response && documentOf(response);
  return doc ? (findFirstTable(doc.node)?.rows?.length ?? 0) : 0;
}

export type ColumnLayout = Record<
  string,
  Pick<ClickyColumn, "grow" | "minWidth" | "maxWidth" | "label" | "shrink">
>;

export function layoutColumns(
  response: ExecutionResponse | null,
  layout?: ColumnLayout,
) {
  if (!response || !layout) return response;
  const document = documentOf(response);
  if (!document) return response;
  const { node } = mapFirstTable(document.node, (table) =>
    table.columns
      ? {
          ...table,
          columns: table.columns.map((column) => ({
            ...column,
            ...layout[column.name],
          })),
        }
      : table,
  );
  const parsed = { ...document, node };
  return withDocument(response, parsed);
}
