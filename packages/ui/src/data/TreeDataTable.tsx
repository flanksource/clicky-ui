import type { SortState } from "../hooks/use-sort";
import { useTreeRows, type TreeExpansionProps, type TreeRow, type TreeRowsAccessors } from "../lib/tree-rows";
import { DataTable, type DataTableColumn, type DataTableProps } from "./DataTable";
import { TreeRowLead } from "./MatrixTreeTable";

export type TreeDataTableProps<T extends Record<string, unknown>> = Omit<
  DataTableProps<T>,
  "data" | "columns" | "getRowId" | "grouping" | "groupingModes" | "groupingMode" | "defaultGroupingMode" | "onGroupingModeChange" | "defaultSort" | "sort" | "onSortChange" | "manualSort"
> &
  TreeRowsAccessors<T> &
  TreeExpansionProps<T> & {
    /** Siblings in the order to show them; with a controlled `sort` the host orders them. */
    roots: T[];
    /**
     * Controlled sort state for the header affordance. Always given together with `onSortChange`.
     * The table never reorders rows itself: `roots` carries the order, so the host re-orders
     * siblings (not rows across parents) when this changes.
     */
    sort?: SortState | null;
    /** Called when a sortable header changes `sort`. */
    onSortChange?: (sort: SortState | null) => void;
    columns: DataTableColumn<T>[];
    /** Key of the column that carries the indent and the expand/collapse chevron. */
    treeColumn: string;
    /** Names a parent node in its expand/collapse button. */
    getAriaLabel: (node: T) => string;
  };

/**
 * A DataTable whose rows form a tree. Parent and leaf nodes share the columns;
 * the tree column indents each row by depth and gives parents a chevron. Tree
 * order is the row order, so the table never sorts or groups rows itself. A host
 * that orders siblings can pass a controlled `sort` + `onSortChange` to get
 * clickable sort headers; without them every header is inert.
 */
export function TreeDataTable<T extends Record<string, unknown>>({
  roots,
  getChildren,
  getKey,
  getAriaLabel,
  treeColumn,
  columns,
  expanded,
  onExpandedChange,
  defaultExpanded,
  sort,
  onSortChange,
  ...table
}: TreeDataTableProps<T>) {
  if (!columns.some((column) => column.key === treeColumn)) {
    throw new Error(`TreeDataTable treeColumn "${treeColumn}" is not one of its columns`);
  }
  if ((sort === undefined) !== (onSortChange === undefined)) {
    throw new Error("TreeDataTable takes sort and onSortChange together: the table never sorts rows itself, so the host must own both");
  }
  const controlledSort = sort !== undefined && onSortChange !== undefined ? { sort, onSortChange, manualSort: true } : null;
  const { rows, toggle } = useTreeRows(roots, { getChildren, getKey }, {
    ...(expanded !== undefined ? { expanded } : {}),
    ...(onExpandedChange ? { onExpandedChange } : {}),
    ...(defaultExpanded !== undefined ? { defaultExpanded } : {}),
  });
  const byNode = new Map<T, TreeRow<T>>(rows.map((row) => [row.node, row]));
  const treeColumns = columns.map((column): DataTableColumn<T> => {
    const rest = controlledSort ? column : { ...column, sortable: false };
    if (column.key !== treeColumn) return rest;
    return {
      ...rest,
      render: (value, node) => {
        const row = byNode.get(node)!;
        const content = column.render ? column.render(value, node) : String(value ?? "");
        return row.hasChildren
          ? <TreeRowLead depth={row.depth} open={row.open} label={getAriaLabel(node)} onToggle={() => toggle(row)}>{content}</TreeRowLead>
          : <TreeRowLead depth={row.depth}>{content}</TreeRowLead>;
      },
    };
  });
  return <DataTable<T> {...table} {...controlledSort} columns={treeColumns} data={rows.map((row) => row.node)} getRowId={(node) => byNode.get(node)!.key} />;
}
