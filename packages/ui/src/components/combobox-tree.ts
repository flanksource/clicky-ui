import { useMemo, useState } from "react";
import { buildPathTree, type PathTreeNode } from "../lib/path-tree";
import type { ComboboxOption } from "./combobox-types";

export type MenuOption = ComboboxOption & {
  level?: number;
  folder?: { expanded: boolean; toggle: () => void };
};

export function useComboboxTree(options: ComboboxOption[], selected: ComboboxOption | undefined, browsing: boolean) {
  const [overrides, setOverrides] = useState(() => new Map<string, boolean>());
  const selectedPath = selected?.treePath ? selected.value : undefined;
  const [previous, setPrevious] = useState(selectedPath);
  if (previous !== selectedPath) {
    setPrevious(selectedPath);
    if (overrides.size) setOverrides(new Map());
  }

  return useMemo((): MenuOption[] => {
    if (!browsing || !options.some(option => option.treePath?.length)) return options;
    const rows: MenuOption[] = [];
    const tree = options.some(option => (option.treePath?.length ?? 0) > 1);
    function visit(nodes: PathTreeNode<ComboboxOption>[], group: string | undefined) {
      for (const node of nodes) {
        const level = node.path.length;
        for (const item of node.items) {
          rows.push({ ...item, label: node.label, ...(tree ? { level } : {}) });
        }
        if (!node.children.length) continue;
        const key = JSON.stringify([group, node.key]);
        const expanded = overrides.get(key) ?? (selected?.group === group &&
          node.path.every((segment, index) => selected?.treePath?.[index] === segment));
        rows.push({
          value: key, label: node.label, level, ...(group !== undefined ? { group } : {}),
          folder: { expanded, toggle: () => setOverrides(current => new Map(current).set(key, !expanded)) },
        });
        if (expanded) visit(node.children, group);
      }
    }
    for (let i = 0; i < options.length;) {
      const option = options[i]!;
      if (!option.treePath?.length) {
        rows.push(tree ? { ...option, level: 1 } : option);
        i++;
        continue;
      }
      const start = i++;
      while (options[i]?.treePath?.length && options[i]?.group === option.group) i++;
      visit(buildPathTree(options.slice(start, i), item => item.treePath!), option.group);
    }
    return rows;
  }, [browsing, options, overrides, selected]);
}

export function moveInTree(rows: MenuOption[], index: number, key: string) {
  const row = rows[index];
  if (!row?.level) return index;
  if (key === "ArrowRight") {
    if (row.folder?.expanded) return index + 1;
    row.folder?.toggle();
  } else if (row.folder?.expanded) {
    row.folder.toggle();
  } else {
    for (let parent = index - 1; parent >= 0; parent--) {
      if (rows[parent]?.level === row.level - 1) return parent;
    }
  }
  return index;
}
