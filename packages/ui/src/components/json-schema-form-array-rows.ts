import { useState } from "react";

type ArrayRow = { item: unknown; key: number; memory: Map<string, unknown> };
type RowSnapshot = {
  items: readonly unknown[];
  rows: ArrayRow[];
  nextKey: number;
  pendingRows?: ArrayRow[];
};

const EMPTY_ITEMS: readonly unknown[] = [];

// A host that keeps its document as text parses it again after every edit, so
// the same item comes back as another object.
const sameItem = (a: unknown, b: unknown) => Object.is(a, b) || JSON.stringify(a) === JSON.stringify(b);

function reconcileRows(items: readonly unknown[], previous?: RowSnapshot): RowSnapshot {
  let nextKey = previous?.nextKey ?? 0;
  const pending = previous?.pendingRows;
  if (pending?.length === items.length && pending.every((row, index) => sameItem(row.item, items[index]))) {
    return { items, rows: pending.map((row, index) => ({ ...row, item: items[index] })), nextKey };
  }

  const rowsByItem = new Map<unknown, ArrayRow[]>();
  for (const row of previous?.rows ?? []) {
    const matches = rowsByItem.get(row.item);
    if (matches) matches.push(row);
    else rowsByItem.set(row.item, [row]);
  }
  const kept = items.map((item) => rowsByItem.get(item)?.shift());
  const left = new Set([...rowsByItem.values()].flat());
  const rows = items.map((item, index) => {
    const row = kept[index];
    if (row) return row;
    const inPlace = previous?.rows[index];
    const match = inPlace && left.has(inPlace) && sameItem(inPlace.item, item) ? inPlace : [...left].find((candidate) => sameItem(candidate.item, item));
    if (!match) return { item, key: nextKey++, memory: new Map<string, unknown>() };
    left.delete(match);
    return { ...match, item };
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

  // Remembers which row each item is about to be, for a control that commits
  // items it moved, added or removed. An edit remembered just before is kept.
  function rememberItems(next: readonly unknown[]) {
    setSnapshot(({ pendingRows, ...snapshot }) => {
      const { rows, nextKey } = reconcileRows(next, { ...snapshot, rows: pendingRows ?? snapshot.rows });
      return { ...snapshot, nextKey, pendingRows: rows };
    });
  }

  return { rows: current.rows, rememberRows, rememberItems };
}
