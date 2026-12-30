import { useState } from "react";

type ArrayRow = { item: unknown; key: number; memory: Map<string, unknown> };
type RowSnapshot = {
  items: readonly unknown[];
  rows: ArrayRow[];
  nextKey: number;
  pendingRows?: ArrayRow[];
};

const EMPTY_ITEMS: readonly unknown[] = [];

function reconcileRows(items: readonly unknown[], previous?: RowSnapshot): RowSnapshot {
  let nextKey = previous?.nextKey ?? 0;
  const pending = previous?.pendingRows;
  if (pending?.length === items.length && pending.every((row, index) => Object.is(row.item, items[index]))) {
    return { items, rows: pending, nextKey };
  }

  const rowsByItem = new Map<unknown, ArrayRow[]>();
  for (const row of previous?.rows ?? []) {
    const matches = rowsByItem.get(row.item);
    if (matches) matches.push(row);
    else rowsByItem.set(row.item, [row]);
  }
  const rows = items.map((item) => rowsByItem.get(item)?.shift() ?? {
    item, key: nextKey++, memory: new Map<string, unknown>(),
  });
  return { items, rows, nextKey };
}

export function useArrayRows(value: unknown) {
  const items = Array.isArray(value) ? value : EMPTY_ITEMS;
  const [snapshot, setSnapshot] = useState(() => reconcileRows(items));
  const current = snapshot.items === items ? snapshot : reconcileRows(items, snapshot);
  if (current !== snapshot) setSnapshot(current);

  // A grid edit replaces the item object. Remember its key until the form
  // commits the edited array, so typing does not remount the active cell.
  function rememberRows(rows: ArrayRow[]) {
    setSnapshot({ ...current, pendingRows: rows });
  }

  return { rows: current.rows, rememberRows };
}
