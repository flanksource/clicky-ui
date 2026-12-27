import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
  type TdHTMLAttributes,
} from "react";
import { useSort, type SortDir, type SortState } from "../hooks/use-sort";
import { type Density } from "../hooks/use-density";
import { DensityValueProvider } from "../hooks/density-provider";
import {
  useOptionalTheme,
  useResolvedTheme,
  type Theme,
} from "../hooks/use-theme";
import { cn } from "../lib/utils";
import { LoadingBar } from "../components/loading";
import { useRouter } from "../rpc/router";
import type { ConfirmReasonOptions } from "../overlay/ConfirmDialog";
import { Modal, type ModalSize } from "../overlay/Modal";
import { useEscapeLayer } from "../overlay/modalStack";
import {
  FilterBar,
  FilterBarFilterPanel,
  FilterBarRangePanel,
  type FilterBarFilter,
  type FilterBarMultiFilterMode,
  type FilterBarNumberValue,
  type FilterBarDurationValue,
  type FilterBarDurationUnit,
  type FilterBarProps,
  type FilterBarRangeProps,
  type FilterBarSearchProps,
} from "../components/FilterBar";
import {
  clearFilterBarFilter,
  dateRangeFilterProps,
  isFilterBarFilterActive,
} from "../components/filter-bar-utils";
import {
  getFilterCandidate,
  getFilterTokens,
  isColumnHideable,
  labelText,
  resolveColumnValue,
} from "./data-table-utils";
import { assertDataTableFilterProps } from "./data-table-server-filters";
import { useInfiniteRows } from "./use-infinite-rows";
import {
  resolveVirtualizeOptions,
  useDataTableVirtual,
} from "./use-data-table-virtual";
import type { MultiSelectOption } from "../components/MultiSelect";
import { Icon, type StaticIconComponent } from "./Icon";
import {
  UiChevronDown,
  UiChevronRight,
  UiClose,
  UiEllipsis,
  UiEyeClosed,
  UiFilterFilled,
  UiFilter,
  UiFullscreen,
  UiArrowLeft,
  UiArrowRight,
  UiArrowUp,
  UiArrowDown,
} from "../icons";
import { useMediaQuery } from "../hooks/use-media-query";
import { useContainerWiderThan } from "../hooks/use-container-width";
import { belowBreakpoint, BREAKPOINTS } from "../lib/breakpoints";
import {
  DensityMenuSection,
  MenuActionSection,
  ThemeMenuSection,
} from "./DataTableMenuSections";
import {
  menuStateFromPointer,
  menuStateFromTrigger,
  useMenuPanelPosition,
  type ColumnMenuState,
} from "./dataTableMenuPosition";
import { DataTablePreferencesSheet } from "./DataTablePreferencesSheet";
import { SortableHeader } from "./SortableHeader";
import { Timestamp } from "./cells/Timestamp";
import {
  chooseTimestampFormat,
  modeToFormat,
  parseTimestamp,
  resolveDateMath,
  TIMESTAMP_RANGE_PRESETS,
  type TimestampFormat,
  type TimestampOptions,
} from "./cells/timestamp-format";
import { TagActionsProvider, TagList } from "./cells/TagList";
import {
  CellFilterActions,
  type CellFilterChange,
  type CellFilterMode,
} from "./cells/CellFilterActions";
import {
  normalizeTags,
  splitTagToken,
  tagActionsFromRecord,
  tagFilterTokens,
  type TagActionsContextValue,
  type TagFilterMode,
  type TagsOptions,
  type TagsValue,
} from "./cells/tag-utils";
import { StatusDot } from "./cells/StatusDot";
import { Money, type MoneyFormatter, type MoneySign } from "./cells/Money";
import { normalizeStatus } from "./cells/status-mapping";
import type { BadgeStatus } from "./Badge";
import {
  dataTableGroupKey,
  dataTableGroupLabel,
  groupRecords,
  isGroupCollapsedByDefault,
  type DataTableGrouping,
  type DataTableGroupingMode,
  type DataTableGroupMetaAlign,
} from "./DataTable.grouping";
import { DataTableGroupingControls } from "./DataTableGroupingControls";
import { SelectionActionBar } from "./SelectionActionBar";
import { DataTableOverflowCue } from "./DataTableOverflowCue";
import { DataTableListItem } from "./DataTableList";
import {
  resolveListRoles,
  type DataTableLayout,
  type DataTableListRole,
} from "./data-table-list";

export type { DataTableLayout, DataTableListRole };

export type { TimestampOptions, TagsOptions };

export type DataTableColumnKind = "timestamp" | "tags" | "status" | "amount";

/** Options for a `kind: "amount"` column. */
export type AmountOptions<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /**
   * Formats the magnitude (never negative) as text. The app owns grouping,
   * decimals and the currency symbol; the column owns the sign convention.
   */
  format: MoneyFormatter;
  /** How a negative amount is written. Defaults to `"minus"`. */
  sign?: MoneySign;
  /** Currency handed to `format`: one for the column, or read from the row. */
  currency?: string | ((row: T) => string | undefined);
  /** Shown for null / undefined values. Defaults to an em dash. */
  placeholder?: ReactNode;
};

export type StatusOptions<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** Maps the raw cell value to a badge status. Return null to fall back to text. */
  map?: (raw: unknown, row: T) => BadgeStatus | null;
  /** Show the normalized status label next to the dot. */
  showLabel?: boolean;
  /** Tooltip text for the status cell. */
  title?: (raw: unknown, row: T) => string;
};

type FilterValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | Array<string | number | boolean>;

type InternalRow<T> = {
  id: string;
  row: T;
};

type ResolvedGroup<T> = {
  key: string;
  records: InternalRow<T>[];
  rows: T[];
  label: ReactNode;
  meta: ReactNode;
  collapsed: boolean;
};

type GroupCollapseState = {
  all?: boolean;
  groups: Record<string, boolean>;
};

// One renderable <tr>. An inline-expanded row contributes a second, separate
// item rather than nesting inside the first: virtualization measures exactly one
// DOM node per item, so an expansion tucked inside its row's fragment would be
// invisible to the measurement and shift every offset below it.
type RowStreamItem<T> =
  | { kind: "group"; group: ResolvedGroup<T> }
  | { kind: "row"; record: InternalRow<T> }
  | { kind: "expansion"; record: InternalRow<T>; content: ReactNode };

type GeneratedFilter<T extends Record<string, unknown>> = {
  column: DataTableColumn<T>;
  kind: "text" | "multi" | "nested-multi" | "number" | "duration";
  options: MultiSelectOption[];
  groups?: Array<{
    groupKey: string;
    label?: string;
    options: MultiSelectOption[];
  }>;
  numberBounds?: {
    min: number;
    max: number;
    step: number;
  };
};

// CARD_CONTROLS are the elements inside a card whose own click must not also
// open the card's row.
const CARD_CONTROLS = "a, button, input, select, textarea, label, summary, [role='button'], [role='menuitem'], [contenteditable='true']";

const DEFAULT_COLUMN_MIN_WIDTH = 64;
const DEFAULT_COLUMN_WIDTH = 160;
const DEFAULT_GROW_COLUMN_WIDTH = 224;
const DEFAULT_SHRINK_COLUMN_WIDTH = 96;
const DEFAULT_CELL_MAX_WIDTH = 288;
const DEFAULT_SHRINK_CELL_MAX_WIDTH = 256;
const COLUMN_WIDTH_STORAGE_PREFIX = "clicky-ui-data-table-column-widths";
const COLUMN_VISIBILITY_STORAGE_PREFIX =
  "clicky-ui-data-table-column-visibility";
const DENSITY_STORAGE_PREFIX = "clicky-ui-data-table-density";

const DATA_TABLE_HEADER_DENSITY_CLASS = "px-table-head-x py-table-head-y";
const DATA_TABLE_CELL_DENSITY_CLASS = "px-table-cell-x py-table-cell-y";

export type DataTableRowDetailContext<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  columns: DataTableColumn<T>[];
  visibleColumns: DataTableColumn<T>[];
  /** Include/exclude by column key, and by the name of each server filter `cellFilters` holds. */
  filterActionsByColumn: Record<string, TagActionsContextValue>;
};

export type DataTableColumn<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** Field path or stable column id. Dotted paths read nested row values. */
  key: string;
  /** Header label. */
  label: ReactNode;
  /**
   * Reads the cell value from the row. When set, it is used for rendering,
   * sorting, and filtering instead of resolving `key` as a (possibly nested)
   * path. Use this for arbitrary SQL columns whose names are empty, contain
   * dots ("a.b" as a literal key, not a nested path), or collide — the `key`
   * then only needs to be a stable, unique column id.
   */
  accessor?: (row: T) => unknown;
  /** Enables header click sorting for this column. */
  sortable?: boolean;
  /** Enables a generated column filter when `autoFilter` is true. */
  filterable?: boolean;
  /** Declares a stable bounded control even when the result set is empty. */
  filterKind?: "number" | "duration";
  /** Unit of duration values returned by filterValue. */
  filterUnit?: FilterBarDurationUnit;
  /** Unit suffix shown by a numeric bounded control. */
  numberUnit?: string;
  /** Native server-filter parameter associated with this rendered column. */
  filterKey?: string;
  /** Converts the raw cell value to the exact scalar sent to the native server filter. */
  serverFilterValue?: (value: unknown, row: T) => unknown;
  /** Converts the raw cell value to the label shown by server-filter actions. */
  serverFilterLabel?: (value: unknown, row: T) => string;
  /** Prefer allocating extra width to this column. */
  grow?: boolean;
  /** Prefer keeping this column compact. */
  shrink?: boolean;
  /** Allows users to drag the column separator. */
  resizable?: boolean;
  /** Allows the column to be toggled from the column menu. */
  hideable?: boolean;
  /** Minimum column width in pixels. */
  minWidth?: number;
  /** Maximum column width in pixels. */
  maxWidth?: number;
  /**
   * Maximum column width in characters of the table's text (CSS `ch`, one "0"
   * of the table font). Padding is inside the bound, as with `maxWidth`. When
   * `maxWidth` is set too, the narrower of the two wins. A `grow` column keeps
   * living on leftover width at rest; the bound still caps its resize.
   */
  maxWidthChars?: number;
  /**
   * Fixed column width in characters of the table's text (CSS `ch`), padding
   * included, for values of a known length such as instants and durations: the
   * column keeps it whatever rows are loaded, until the reader resizes it.
   */
  widthChars?: number;
  /** Cell and header text alignment. */
  align?: "left" | "center" | "right";
  /** Custom cell renderer. */
  render?: (value: unknown, row: T) => ReactNode;
  /**
   * Where the column lands when the table lays out as a list (`layout`).
   * Unset: the first column is the title, the first `kind: "status"` column
   * the status, and every other column a meta item.
   */
  listRole?: DataTableListRole;
  /**
   * Renderer used in the list layout instead of `render` — an icon for a
   * status, a compact token for a meta item. Returning null drops the item
   * from the meta line, as does an empty value.
   */
  listRender?: (value: unknown, row: T) => ReactNode;
  /** Sort key derived from the raw value and row. */
  sortValue?: (value: unknown, row: T) => unknown;
  /** Filter token or tokens derived from the raw value and row. */
  filterValue?: (value: unknown, row: T) => FilterValue;
  /** Classes applied to cells in this column. */
  cellClassName?: string;
  /** Classes applied to the header cell. */
  headerClassName?: string;
  /**
   * Built-in cell kind. When set, DataTable supplies a default renderer,
   * a default `sortValue` and a default `filterValue` (all overridable).
   * - "timestamp": adaptive format (relative / time / short / iso) chosen
   *   from the spread of values in `data`.
   * - "tags": chip list with `+N` overflow; auto-multi-filter on tag tokens.
   * - "status": colored dot with the standard error/warning/success palette
   *   (token-mapped — "ERROR", "failed", "fatal" all collapse to "error").
   * - "amount": a money figure — right-aligned, tabular-nums, never wrapped
   *   or truncated, negatives in the `negative` colour token, null shown as an
   *   explicit placeholder. Requires `amount.format`; sorts and bounds-filters
   *   numerically (decimal strings included).
   */
  kind?: DataTableColumnKind;
  timestamp?: TimestampOptions;
  tags?: TagsOptions;
  status?: StatusOptions<T>;
  amount?: AmountOptions<T>;
};

export type DataTableColumnInput<
  T extends Record<string, unknown> = Record<string, unknown>,
> = DataTableColumn<T> | string;

/**
 * Server-side pagination control surfaced as a footer strip below the table.
 * The DataTable never slices data itself; callers refetch when the page or
 * pageSize changes.
 */
export type DataTablePagination = {
  /** Current zero-indexed page. */
  page: number;
  /** Number of rows requested per page. */
  pageSize: number;
  /** Total row count if known; enables "Page X of Y". */
  total?: number;
  /**
   * What the pages hold when the table groups it into fewer rows of its own:
   * its plural noun, e.g. "spans", and how many of them are on this page.
   */
  counted?: { noun: string; onPage: number };
  /**
   * Whether `total` is a count ("eq") or a lower bound ("gte"). A backend that
   * stops counting past a threshold reports a bound, and rendering it as a
   * count would state a number nobody promised.
   */
  totalRelation?: "eq" | "gte";
  /**
   * The server's answer for whether rows follow this page. Preferred over
   * inferring the end of the data from a short page: the two are different
   * facts, and only the server knows which one happened.
   */
  hasMore?: boolean;
  /**
   * Called when the user moves to another page. Absent when the surface cannot
   * name a position past its first page — an operation with no offset or cursor
   * parameter. Such a table still counts and still resizes; it just has nowhere
   * to step to, so the step controls are not rendered.
   */
  onPageChange?: (page: number) => void;
  /** Called when the page size select changes. */
  onPageSizeChange: (pageSize: number) => void;
  /** Available page sizes. Defaults to [25, 50, 100, 200]. */
  pageSizeOptions?: number[];
  /**
   * Cursor paging. When present the footer steps through the cursors the
   * server minted instead of by page number — a cursor names a position in an
   * ordered result, so there is no cursor for a page nobody has visited and
   * the page-number jump is not offered.
   */
  cursor?: DataTableCursorPagination;
};

/**
 * DataTableCursorPagination is the caller's half of a cursor walk. The tokens
 * are opaque: they are handed back unchanged and never parsed.
 */
export type DataTableCursorPagination = {
  /** The cursor this page was fetched with; undefined on the first page. */
  current?: string;
  /** The cursor that resumes after this page; absent when the data is exhausted. */
  next?: string;
  /** Fetch the page at this cursor; undefined returns to the first page. */
  onCursorChange: (cursor: string | undefined) => void;
};

/**
 * isSinglePage reports whether the rows on screen are the whole result.
 *
 * It is the question a client-side sort turns on. Sorting one page of many
 * reorders that page and nothing else, which reads as a sort of the table and is
 * not one — but when there is no page after this one, sorting these rows *is*
 * sorting the table, and withholding the header helps nobody.
 *
 * `hasMore` is preferred over inferring the end of the data from a short page:
 * the two are different facts and only the server knows which one happened. A
 * lower-bound total says nothing about the end, so it is not read as one; the
 * short-page inference is the last resort, and matches what the footer already
 * falls back to.
 */
function isSinglePage(
  pagination: DataTablePagination | undefined,
  visibleRowCount: number,
): boolean {
  if (!pagination) return true;
  if (pagination.cursor) {
    return (
      pagination.cursor.current === undefined &&
      pagination.cursor.next === undefined
    );
  }
  if (pagination.page !== 0) return false;
  if (pagination.hasMore != null) return !pagination.hasMore;
  if (pagination.total != null && pagination.totalRelation !== "gte") {
    return pagination.total <= pagination.pageSize;
  }
  return visibleRowCount < pagination.pageSize;
}

/**
 * DataTableInfinite turns a server-paged table into one continuous list: the
 * caller accumulates the pages it has fetched and hands the whole run in as
 * `data`, and the table asks for the next one as the reader reaches the end.
 *
 * It is distinct from `virtualize`, which windows the DOM for rows the caller
 * already holds. Here the rows do not exist yet, so the two facts that matter
 * are the server's — whether more follow, and whether the request for them is
 * already in flight. Inferring either from `data.length` is what turns a slow
 * page into a duplicate request, and the end of the data into a spinner that
 * never stops. The two compose: virtualizing accumulated pages is the point.
 *
 * Passing this alongside `pagination` is the normal case rather than a
 * conflict: the footer keeps reporting the count and page size, and only the
 * step controls are withdrawn, because a position nobody can step back to is
 * not one worth rendering a button for.
 */
export type DataTableInfinite = {
  /** The server's answer for whether rows follow what has been loaded. */
  hasMore: boolean;
  /** A request for the next page is in flight; the table must not ask again. */
  loading: boolean;
  /** Fetch and append the next page. */
  onLoadMore: () => void;
};

export type DataTableMenuAction = {
  id: string;
  label: ReactNode;
  description?: ReactNode;
  icon?: StaticIconComponent;
  iconClassName?: string;
  disabled?: boolean;
  /** Heading the action is grouped under in the overflow menu. Actions with
   * the same section render together below one label; defaults to "Download"
   * so existing download actions keep their heading. An empty string groups
   * without a heading, for a short list where one would only add noise. */
  section?: string;
  /**
   * Nested actions. An action that has them is a submenu trigger: it opens a
   * flyout of its children and its own `onSelect` never runs. This is what
   * keeps a menu of a dozen formats to one row.
   */
  children?: DataTableMenuAction[];
  onSelect: () => void;
};

export type DataTableRowSelection<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** Controlled set of selected row ids, resolved through `getRowId`. */
  selectedRowIds: readonly string[];
  /** Called with the next ids and the matching rows currently loaded. */
  onSelectionChange: (selectedRowIds: string[], selectedRows: T[]) => void;
  /** Optional predicate for rows that cannot be selected. */
  isRowSelectable?: (row: T) => boolean;
  /** Toggle selection when the user clicks anywhere on a selectable row. */
  toggleOnRowClick?: boolean;
  /**
   * Offer the header and group checkboxes that select many rows at once.
   * Defaults to true; false leaves only per-row checkboxes, for a selection
   * that must stay at one row.
   */
  selectAll?: boolean;
  /**
   * Extends the selection past the loaded page. Without it the header checkbox
   * is the whole story and it only reaches rows the table is holding, which
   * reads as "select all" but stops at the page boundary.
   */
  selectAllPages?: DataTableSelectAllPages;
};

/**
 * The caller's half of a cross-page selection. The table knows how many rows it
 * has and how many are selected; it cannot know the rows it never fetched, so
 * resolving them stays with whoever owns the query.
 */
export type DataTableSelectAllPages = {
  /**
   * What the selection can widen to, narrowest first. A table showing one
   * group of a larger result offers that group before the whole match, so
   * "select all" means the rows in front of the reader before it means every
   * row the filters allow. One scope is the ordinary case.
   */
  scopes: readonly DataTableSelectAllScope[];
  /** The caller-selected logical scope. Its rows need not be materialized. */
  selectedScopeId?: string;
  /** True while a scope is still resolving. */
  loading?: boolean;
  /** Plural noun for the rows, used in the notice. Defaults to "rows". */
  noun?: string;
};

export type DataTableSelectAllScope = {
  /** Stable identity used when this scope becomes the logical selection. */
  id?: string;
  /** Rows this scope covers. Defaults to `pagination.total`. */
  total?: number;
  /**
   * Selects every row in the scope, adding to whatever is already selected.
   * Usually async, since the caller has to fetch the pages it has not loaded
   * before it can hand their ids back through `onSelectionChange`.
   */
  onSelectAll: () => void;
  /** Button label. Defaults to `Select all ${total} ${noun}`. */
  label?: string;
};

/** Passed to `selectionActions` while rows are selected. */
export type DataTableSelectionContext<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  selectedRowIds: string[];
  /** The selected rows currently loaded, in render order. */
  selectedRows: T[];
  /** A server-owned selection whose rows have deliberately not been fetched. */
  selectedScope?: { id: string; total: number };
  /** Empties the selection through the same `onSelectionChange` callback. */
  clearSelection: () => void;
};

/**
 * Copy for the prompt a bulk action puts in front of itself. The count is the
 * one number that makes a bulk confirmation worth stopping for, and the table
 * is the only side that knows it — so `message` can be a function of the
 * selection rather than a fixed string the caller has to keep in sync.
 */
export type DataTableSelectionConfirm<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** Heading of the prompt. Defaults to the action's own label. */
  title?: ReactNode;
  message?: ReactNode | ((context: DataTableSelectionContext<T>) => ReactNode);
  /** Label of the button that proceeds. Defaults to the action's label. */
  confirmLabel?: string;
  /** Label of the button that backs out. Defaults to "Cancel". */
  cancelLabel?: string;
  /**
   * Collects a reason with the confirmation (why a request is being rejected).
   * The trimmed text reaches the action's `onSelect` as `options.reason`, and
   * with `required` the confirm button stays disabled while it is blank.
   */
  reason?: ConfirmReasonOptions;
};

/** What the confirmation collected, passed to an action's `onSelect` as its second argument. */
export type DataTableSelectionRunOptions = {
  reason?: string;
};

/**
 * A bulk action the table renders for itself, rather than markup the caller
 * assembles. It is a `DataTableMenuAction` with the selection wired in: the
 * same id / label / icon / section / children shape, so the overflow menu keeps
 * one renderer and one set of submenu rules, and an `onSelect` that is handed
 * the rows it acts on.
 *
 * Everything it adds is something a bulk action has and a preferences entry
 * does not. A bulk action is a request against real rows, so it can be slow
 * (`onSelect` may return a promise), it can be the reason the reader ticked the
 * boxes at all (`primary`), it can be the one nobody meant to click
 * (`variant: "destructive"`), and it can be the one that deserves to be asked
 * about twice (`confirm`).
 */
/** Where a bulk action renders on the selection bar. */
export type SelectionActionDisplay = "button" | "menu" | "overflow";

/** Handed to an action's custom `menu` body. */
export type DataTableSelectionMenuContext<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** The selection the action will act on. */
  context: DataTableSelectionContext<T>;
  /** Dismisses the dropdown. */
  close: () => void;
  /** True while any action on this bar is in flight; disable your controls. */
  busy: boolean;
  /**
   * Runs work through the bar's own plumbing — this action's pending spinner,
   * the sibling lock, the confirm prompt. Call it instead of the mutation
   * directly, or the bar has no idea anything is running.
   */
  run: (task: {
    pendingLabel?: ReactNode;
    confirm?: boolean | DataTableSelectionConfirm<T>;
    onSelect: (
      context: DataTableSelectionContext<T>,
      options?: DataTableSelectionRunOptions,
    ) => void | Promise<void>;
  }) => void;
};

export type DataTableSelectionAction<
  T extends Record<string, unknown> = Record<string, unknown>,
> = Omit<DataTableMenuAction, "onSelect" | "children"> & {
  /**
   * Runs the action against the current selection. Returning a promise puts
   * this button in a pending state and locks the rest of the cluster until it
   * settles: the slow half of a bulk call is also the half that can be fired
   * twice, and the rows it is rewriting are already under the reader's cursor.
   */
  onSelect: (
    context: DataTableSelectionContext<T>,
    options?: DataTableSelectionRunOptions,
  ) => void | Promise<void>;
  /**
   * Nested actions. As in the preferences menu, a parent that has them is a
   * submenu trigger and its own `onSelect` never runs. Inline, the parent is a
   * named dropdown of its children — "Status ▾" over the statuses it can set;
   * in the overflow menu it is a submenu.
   */
  children?: DataTableSelectionAction<T>[];
  /**
   * How the bar renders this action, overriding what it would otherwise infer:
   *
   *   "button"   — its own toolbar button.
   *   "menu"     — a named inline dropdown ("Status ▾"), bodied by `menu` if
   *                given and by `children` otherwise. Never collapses: naming a
   *                dropdown is the caller saying the row has space for it.
   *   "overflow" — an item in the trailing ⋯ menu.
   *
   * Left unset, an action with `menu` is a dropdown, one with `children` or a
   * `section` is overflow (a flyout needs an anchor, a heading needs a menu),
   * and anything else is a button subject to `primary` and the cap.
   */
  display?: SelectionActionDisplay;
  /**
   * A menu body that is not a list of commands — a filterable, tri-state set of
   * labels, say, applied as one edit when the menu closes. Handed straight to
   * DropdownMenu's own render prop, so this adds a body, not a second menu.
   *
   * Implies `display: "menu"`, and like `children` it makes the action a
   * trigger: its `onSelect` never runs. The body routes work back through
   * `run` so the bar still owns the pending spinner and the sibling lock.
   */
  menu?: (menu: DataTableSelectionMenuContext<T>) => ReactNode;
  /**
   * Keeps the action on the toolbar as its own button. Once any action claims
   * `primary` the ones that do not fall into the overflow menu, because a
   * caller that has named its important action has already said what the
   * toolbar is for. With none claimed, position decides.
   */
  primary?: boolean;
  /** Button styling. "destructive" is the only one that changes what the
   * action means rather than how loudly it says it. */
  variant?: "default" | "outline" | "ghost" | "destructive";
  /** Ask before running. `true` uses the default copy. */
  confirm?: boolean | DataTableSelectionConfirm<T>;
  /** Label shown while `onSelect` is in flight. Defaults to the normal label. */
  pendingLabel?: ReactNode;
};

/** Passed to a `footer` render function. */
export type DataTableFooterContext = {
  /** Rows left after filtering — what the table is showing. */
  visibleRowCount: number;
  /** Rows handed to the table before filtering. */
  totalRowCount: number;
  loading: boolean;
};

/** Passed to a `summaryRow` cell function. */
export type DataTableSummaryContext<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** Rows left after filtering, in display order — what the table is showing. */
  rows: T[];
  column: DataTableColumn<T>;
};

/**
 * A totals row whose cells line up with the columns. Unlike `footer`, which is
 * one free-form strip below the table, each cell sits under its own column and
 * shares its alignment, so a column of figures and its total read as one.
 */
export type DataTableSummaryRow<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** Shown in the first visible column when `cells` has nothing for it. */
  label?: ReactNode;
  /**
   * Cell content by column key: a node, or a function of the filtered rows.
   * A column with no entry (or a hidden one) renders an empty cell. A key that
   * names no column at all is an error.
   */
  cells: Record<
    string,
    ReactNode | ((context: DataTableSummaryContext<T>) => ReactNode)
  >;
};

type DataTableInnerProps<
  T extends Record<string, unknown> = Record<string, unknown>,
> = {
  /** Rows to render. The table does not fetch or mutate row data. */
  data: T[];
  /** Error content rendered as an accessible full-width row in the table body. */
  error?: ReactNode;
  /**
   * Column descriptors. Pass a bare string for a default column —
   * `"foo"` is equivalent to `{ key: "foo", label: "foo" }` — handy for
   * ad-hoc query results where the column metadata is just a list of names.
   * Mix and match strings with full descriptors as needed.
   */
  columns: Array<DataTableColumnInput<T>>;
  /** Shows skeleton/loading rows instead of data rows. */
  loading?: boolean;
  /** Message shown while `loading` is true. */
  loadingMessage?: ReactNode;
  /** Number of skeleton rows to render while loading. */
  loadingRowCount?: number;
  /** Message used when there are no rows after filtering. */
  emptyMessage?: string;
  /**
   * Row virtualization. Only the rows near the viewport stay in the DOM; the
   * rest are represented by spacer rows above and below the window. Row heights
   * are measured, so variable-height cells need no height hint.
   *
   * Reach for it above roughly 200 rows. Off by default because it changes what
   * find-in-page, print and a screen reader see — that is the caller's call, not
   * something to infer from `data.length`.
   *
   * Composes with `infinite` (virtualizing accumulated server pages is the point
   * of both) and with `pagination`. Column widths are pinned on first measure
   * once active, so they do not resize as you scroll.
   */
  virtualize?: boolean | { overscan?: number; estimateRowHeight?: number };
  /** Classes applied to the table shell. */
  className?: string;
  /**
   * Classes for the scrollable table region. Defaults to `min-h-0 flex-1`
   * (fills a bounded flex parent). Pass e.g. `max-h-[26rem]` to cap height.
   */
  scrollContainerClassName?: string;
  /** Generate filters from filterable columns. */
  autoFilter?: boolean;
  /** Controlled bounded filter selections, e.g. when persisted in the route URL. */
  boundedFilters?: Record<string, FilterBarDurationValue>;
  onBoundedFiltersChange?: (filters: Record<string, FilterBarDurationValue>) => void;
  /**
   * Show the built-in global search input. Defaults to `autoFilter` — the box
   * narrows rows client-side, so it only mounts by default where DataTable
   * already owns filtering. Set it explicitly to search a table that generates
   * no column filters; combine with `manualFilter` plus `globalFilter` /
   * `onGlobalFilterChange` (or use `externalSearch`) to drive a source query.
   */
  showGlobalFilter?: boolean;
  /** Controlled global search value. */
  globalFilter?: string;
  /** Called when the global search changes. */
  onGlobalFilterChange?: (value: string) => void;
  /** Placeholder for the global search input. */
  globalFilterPlaceholder?: string;
  /** Initial sort state. */
  defaultSort?: { key: string; dir?: SortDir };
  /** Controlled sort state, for server-backed tables. */
  sort?: SortState | null;
  /** Called when a sortable header changes the controlled sort state. */
  onSortChange?: (sort: SortState | null) => void;
  /** When true, header sorting updates state but does not reorder `data`. */
  manualSort?: boolean;
  /**
   * When true, filters update state but do NOT narrow `data`. The mirror of
   * `manualSort`: the source owns filtering and DataTable only renders the
   * controls. Suppresses the client-side filter pass, the built-in search's row
   * narrowing, and the column-derived time range.
   */
  manualFilter?: boolean;
  /** Extra props forwarded to the internal FilterBar. */
  filterBarProps?: Omit<FilterBarProps, "search" | "filters">;
  /**
   * Caller-owned search input rendered in the FilterBar's search slot. Unlike
   * `globalFilter`, this does NOT filter rows client-side — it is a controlled
   * input the caller wires to a server-side query (e.g., an operation's `q`
   * parameter). Takes precedence over the built-in global filter input.
   */
  externalSearch?: FilterBarSearchProps;
  /**
   * Caller-owned time-range control rendered in the FilterBar. Like
   * `externalSearch`/`externalFilters`, it does NOT filter rows client-side —
   * the caller wires it to a server-side query (e.g. an operation's
   * `time-from`/`time-to` parameters). Takes precedence over any
   * column-derived time range.
   */
  externalTimeRange?: FilterBarRangeProps;
  /**
   * Extra filter pills supplied by the caller (e.g., operation query
   * parameters surfaced via parametersToFormConfig) that should appear in the
   * FilterBar alongside the column-derived filters. Rendered before the
   * column filters so the caller's natural ordering wins.
   */
  externalFilters?: FilterBarFilter[];
  /** Current modes for native server-backed cell filters. */
  cellFilters?: Record<string, Record<string, CellFilterMode>>;
  /** Called when a cell's include/exclude hover action changes. */
  onCellFilterChange?: (change: CellFilterChange) => void;
  /**
   * Server-side pagination footer. When provided, a small page-size / prev /
   * next strip is rendered below the table; the DataTable does NOT slice
   * `data` itself, callers are expected to refetch when `onPageChange` or
   * `onPageSizeChange` fires.
   */
  pagination?: DataTablePagination;
  /**
   * Server-driven infinite scroll. The caller owns the accumulated rows; this
   * only says when to ask for more. Combines with `pagination` — see
   * DataTableInfinite.
   */
  infinite?: DataTableInfinite;
  /**
   * Handle on the scrollable table region, for a caller that has to drive the
   * scroll position itself — pinning a live tail to the bottom, say. The table
   * never writes through it; it is exposed because a follow mode has to be able
   * to keep the newest row in view, and nothing outside the component can reach
   * that element otherwise.
   */
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
  /** Stable row id extractor. Defaults to the row index. */
  getRowId?: (row: T, index: number) => string;
  /** Controlled checkbox selection for entity/bulk-action tables. */
  rowSelection?: DataTableRowSelection<T>;
  /**
   * The one row a master-detail host has open, by `getRowId`. Rows then carry
   * `aria-selected` (true for this row, false for the rest) and the same
   * selected-row background as a checked row; `null` means none is selected.
   * It adds no checkbox and no click behaviour — wire `onRowClick` for that.
   * Leave it undefined and rows carry no `aria-selected`.
   */
  selectedRowId?: string | null;
  /**
   * Bulk actions, rendered in the toolbar beside the table menu while
   * `rowSelection` holds a non-empty selection — next to what the selection
   * covers, and above the rows it acts on. Ignored without `rowSelection`.
   *
   * A list is the form to reach for: the table renders the buttons, the count,
   * the Clear, the overflow menu, the pending state while an async action is in
   * flight, and the prompt in front of a destructive one — the same way it
   * renders `menuActions`. The render-prop form stays for the cluster that is
   * genuinely bespoke (a running total, a bar with its own layout) and hands
   * back the plumbing only.
   */
  selectionActions?:
    | DataTableSelectionAction<T>[]
    | ((context: DataTableSelectionContext<T>) => ReactNode);
  /**
   * Where the bulk cluster goes while rows are selected.
   *
   *   "takeover" — it replaces the filter row in place: the filters stay
   *      mounted behind it and come back when the selection clears, so nothing
   *      below the bar moves. Only honoured for the descriptor (array) form of
   *      `selectionActions`; a render-prop cluster is the caller's own markup
   *      and the table cannot claim the row on its behalf.
   *   "toolbar" (the default) — the cluster rides in the filter bar's trailing
   *      slot beside the table menu, sharing the row with the filters.
   *   false — the table renders no bulk cluster at all, so a host can mount a
   *      single `SelectionActionBar` across several tables and act on their
   *      combined selection. Selection itself (checkboxes, `rowSelection`,
   *      the select-all-pages notice) is unaffected. Combining it with
   *      `selectionActions` is an error: there would be nowhere to render them.
   */
  selectionBar?: "takeover" | "toolbar" | false;
  /**
   * Extra classes for a row's `<tr>`, applied last so tailwind-merge lets the
   * caller override the built-in hover / selected backgrounds.
   */
  getRowClassName?: (row: T) => string | undefined;
  /**
   * Replaces the default "N of M rows" strip below the table. When
   * `pagination` is also set, this renders directly above the pager instead.
   */
  footer?: ReactNode | ((context: DataTableFooterContext) => ReactNode);
  /**
   * A column-aligned totals row, pinned to the bottom of the table's scroll
   * area. Not rendered while there are no rows to total, nor in the card and
   * list layouts (they have no columns to align to).
   */
  summaryRow?: DataTableSummaryRow<T>;
  /**
   * Splits the rendered rows into collapsible groups, each introduced by a
   * full-width header row. Grouping presents what is already on screen: it
   * runs after filtering, sorting and pagination, so it never reorders rows
   * within a group and never pulls in rows from another page.
   */
  grouping?: DataTableGrouping<T>;
  /** Selectable grouping strategies rendered in the native FilterBar picker. */
  groupingModes?: Array<DataTableGroupingMode<T>>;
  /** Controlled grouping-mode value. Requires `onGroupingModeChange`. */
  groupingMode?: string;
  /** Initial grouping mode when DataTable owns the picker state. */
  defaultGroupingMode?: string;
  /** Called when the native grouping picker changes. */
  onGroupingModeChange?: (value: string) => void;
  /** Called when a clickable row is selected. */
  onRowClick?: (row: T) => void;
  /** Predicate controlling whether a row is clickable. */
  isRowClickable?: (row: T) => boolean;
  /** Optional href for row link affordances. */
  getRowHref?: (row: T) => string | undefined;
  /** Detail content rendered for expanded rows or dialog details. */
  renderExpandedRow?: (
    row: T,
    context: DataTableRowDetailContext<T>,
  ) => ReactNode;
  /** Controlled ids of rows with inline detail open. */
  expandedRowIds?: string[];
  /** Called with the next open row ids when an inline detail row is toggled. */
  onExpandedRowIdsChange?: (ids: string[]) => void;
  /** Render each result as a full-width card while retaining filters and paging. */
  renderCard?: (row: T) => ReactNode;
  /**
   * Grid or list. "auto" lays the rows out as a list — title and status, then
   * a meta line, per each column's `listRole` — while the table's container is
   * narrower than `listBreakpoint`, and as the grid otherwise. Sorting moves
   * to the preferences menu in the list; filters, selection, row click and
   * row detail work in both. Defaults to "table".
   */
  layout?: DataTableLayout;
  /** Container width in pixels below which `layout: "auto"` lists. Defaults to the `sm` breakpoint (640). */
  listBreakpoint?: number;
  /**
   * Content rendered between the filter bar and the rows — a panel one of the
   * bar's own controls discloses, so it opens under the control and not above it.
   */
  toolbarPanel?: ReactNode;
  /**
   * How `renderExpandedRow` detail is surfaced when a row is clicked.
   * - "row" (default): expands an inline detail row beneath the clicked row.
   *   Multiple rows can be open at once.
   * - "dialog": opens the detail content in a centered modal; one row at a
   *   time. The same `renderExpandedRow` (and its context) drives both styles.
   */
  detailStyle?: "row" | "dialog";
  /**
   * Title for the detail dialog (detailStyle="dialog"). Pass a function to
   * derive a per-row title, e.g. `(row) => \`Session ${row.sessionId}\``.
   */
  detailDialogTitle?: ReactNode | ((row: T) => ReactNode);
  detailDialogFooter?: (row: T) => ReactNode;
  /** Modal size for the detail dialog. Defaults to "lg". */
  detailDialogSize?: ModalSize;
  /** Enables column drag resize handles. */
  resizableColumns?: boolean;
  /** Persists column widths to localStorage. */
  persistColumnWidths?: boolean;
  /** Storage key for persisted column widths. */
  columnResizeStorageKey?: string;
  /** Enables column visibility controls. */
  hideableColumns?: boolean;
  /** Persists column visibility to localStorage. */
  persistColumnVisibility?: boolean;
  /** Storage key for persisted column visibility. */
  columnVisibilityStorageKey?: string;
  /**
   * Column keys that start hidden but stay listed in the column menu, unlike
   * Clicky's `hiddenColumns`, which removes a column outright. Persisted
   * visibility is stored as overrides of these defaults.
   */
  defaultHiddenColumns?: string[];
  /** Controlled row density. */
  density?: Density;
  /** Initial row density for uncontrolled usage. */
  defaultDensity?: Density;
  /** Called when density changes. */
  onDensityChange?: (density: Density | undefined) => void;
  /** Persists density to localStorage. */
  persistDensity?: boolean;
  /** Storage key for persisted density. */
  densityStorageKey?: string;
  /** Shows density controls in the column menu. */
  showDensityControl?: boolean;
  /**
   * Current value of the theme menu shown in the column / preferences popover.
   * The inner DataTable does not apply this value itself — it's the menu's
   * displayed selection. The outer `DataTable` wrapper manages this state and
   * paints a wrapper-level `data-theme`.
   */
  themeMenuValue?: Theme;
  onThemeChange?: (theme: Theme) => void;
  /** Shows theme controls in the column menu. */
  showThemeControl?: boolean;
  /** Shows per-column filter buttons in table headers. */
  showHeaderFilters?: boolean;
  /** Extra actions rendered in the table preferences menu. */
  menuActions?: DataTableMenuAction[];
};

export type DataTableProps<
  T extends Record<string, unknown> = Record<string, unknown>,
> = Omit<DataTableInnerProps<T>, "themeMenuValue"> & {
  /**
   * Theme painted on the table root and shown in the column-menu Theme
   * section. Omit it to follow the enclosing `<ThemeProvider>` (the table
   * re-themes when the app toggles; with no provider it follows the OS).
   * When given, the prop is the source of truth and is read on every render,
   * so a changed value re-themes the table. With `onThemeChange` omitted, a
   * pick from the table's own theme menu applies until the prop changes.
   */
  theme?: Theme;
  /**
   * Render a fullscreen-toggle button in the FilterBar's trailing slot
   * (just before the column-menu trigger). When clicked, the table re-renders
   * inside a full-viewport `<Modal>`. Defaults to `false`.
   */
  showFullscreenControl?: boolean;
  /** Title shown in the fullscreen modal. */
  fullscreenTitle?: ReactNode;
  /**
   * `aria-label` and `title` for the fullscreen toggle button. Defaults to
   * "Open table full screen". LogsTable overrides to "Open logs full screen".
   */
  fullscreenButtonLabel?: string;
};

function assertDataTableGroupingProps<T>({
  grouping,
  groupingModes,
  groupingMode,
  defaultGroupingMode,
  onGroupingModeChange,
}: {
  grouping: DataTableGrouping<T> | undefined;
  groupingModes: Array<DataTableGroupingMode<T>> | undefined;
  groupingMode: string | undefined;
  defaultGroupingMode: string | undefined;
  onGroupingModeChange: ((value: string) => void) | undefined;
}) {
  if (grouping && groupingModes) {
    throw new Error("DataTable accepts grouping or groupingModes, not both");
  }
  if (!groupingModes) {
    if (groupingMode !== undefined || defaultGroupingMode !== undefined) {
      throw new Error("DataTable groupingMode values require groupingModes");
    }
    return;
  }
  if (groupingModes.length === 0) {
    throw new Error("DataTable groupingModes must not be empty");
  }
  const values = new Set(groupingModes.map((mode) => mode.value));
  if (values.size !== groupingModes.length) {
    throw new Error("DataTable groupingModes values must be unique");
  }
  if (groupingMode !== undefined && !onGroupingModeChange) {
    throw new Error(
      "DataTable controlled groupingMode requires onGroupingModeChange",
    );
  }
  if (groupingMode !== undefined && defaultGroupingMode !== undefined) {
    throw new Error(
      "DataTable cannot combine groupingMode with defaultGroupingMode",
    );
  }
  const selected = groupingMode ?? defaultGroupingMode;
  if (selected !== undefined && !values.has(selected)) {
    throw new Error(`DataTable grouping mode "${selected}" does not exist`);
  }
}

function DataTableInner<T extends Record<string, unknown>>({
  data,
  error,
  columns: columnsInput,
  loading = false,
  loadingMessage = "Loading results…",
  loadingRowCount = 8,
  emptyMessage = "No data",
  virtualize,
  className,
  scrollContainerClassName,
  autoFilter = false,
  boundedFilters,
  onBoundedFiltersChange,
  showGlobalFilter,
  manualFilter = false,
  globalFilter,
  onGlobalFilterChange,
  globalFilterPlaceholder = "Search all columns…",
  defaultSort,
  sort: controlledSort,
  onSortChange,
  manualSort = false,
  filterBarProps,
  externalSearch,
  externalTimeRange,
  externalFilters,
  cellFilters,
  onCellFilterChange,
  pagination,
  infinite,
  scrollContainerRef,
  getRowId,
  rowSelection,
  selectedRowId,
  selectionActions,
  selectionBar: selectionBarPlacement = "toolbar",
  getRowClassName,
  footer,
  summaryRow,
  grouping,
  groupingModes,
  groupingMode,
  defaultGroupingMode,
  onGroupingModeChange,
  onRowClick,
  isRowClickable,
  getRowHref,
  renderExpandedRow,
  expandedRowIds,
  onExpandedRowIdsChange,
  renderCard,
  layout = "table",
  listBreakpoint = BREAKPOINTS.sm,
  toolbarPanel,
  detailStyle = "row",
  detailDialogTitle,
  detailDialogFooter,
  detailDialogSize = "lg",
  resizableColumns = true,
  persistColumnWidths = true,
  columnResizeStorageKey,
  hideableColumns = true,
  persistColumnVisibility = true,
  columnVisibilityStorageKey,
  defaultHiddenColumns: defaultHiddenColumnsInput,
  density,
  defaultDensity,
  onDensityChange,
  persistDensity = true,
  densityStorageKey,
  showDensityControl,
  themeMenuValue,
  onThemeChange,
  showThemeControl = false,
  showHeaderFilters = true,
  menuActions,
}: DataTableInnerProps<T>) {
  assertDataTableGroupingProps({
    grouping,
    groupingModes,
    groupingMode,
    defaultGroupingMode,
    onGroupingModeChange,
  });
  if (renderCard && layout !== "table") {
    throw new Error('DataTable renderCard cannot be combined with layout="list" or "auto"');
  }
  const { ref: layoutRef, wider: roomyForTable } =
    useContainerWiderThan(listBreakpoint);
  const listMode = layout === "list" || (layout === "auto" && !roomyForTable);
  const columns = useMemo<DataTableColumn<T>[]>(
    () =>
      columnsInput.map((column) =>
        typeof column === "string" ? { key: column, label: column } : column,
      ),
    [columnsInput],
  );
  const columnKeysSignature = useMemo(
    () => columns.map((column) => column.key).join("|"),
    [columns],
  );
  const resolvedColumnResizeStorageKey =
    columnResizeStorageKey ??
    `${COLUMN_WIDTH_STORAGE_PREFIX}:${columnKeysSignature}`;
  const resolvedColumnVisibilityStorageKey =
    columnVisibilityStorageKey ??
    `${COLUMN_VISIBILITY_STORAGE_PREFIX}:${columnKeysSignature}`;
  const resolvedDensityStorageKey =
    densityStorageKey ?? `${DENSITY_STORAGE_PREFIX}:${columnKeysSignature}`;
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(
    () =>
      persistColumnWidths
        ? readStoredColumnWidths(resolvedColumnResizeStorageKey, columns)
        : {},
  );
  const defaultHiddenSignature = (defaultHiddenColumnsInput ?? []).join("|");
  const defaultHiddenColumns = useMemo<ReadonlySet<string>>(
    () => new Set(defaultHiddenColumnsInput ?? []),
    [defaultHiddenSignature],
  );
  const [hiddenColumns, setHiddenColumns] = useState<Record<string, boolean>>(
    () =>
      persistColumnVisibility
        ? readStoredHiddenColumns(
            resolvedColumnVisibilityStorageKey,
            columns,
            defaultHiddenColumns,
          )
        : pruneHiddenColumns({}, columns, defaultHiddenColumns),
  );
  const densityControlled = density !== undefined;
  const [localDensityOverride, setLocalDensityOverride] = useState<
    Density | undefined
  >(() => {
    if (densityControlled) return density;
    if (persistDensity)
      return (
        readStoredDensityOverride(resolvedDensityStorageKey) ?? defaultDensity
      );
    return defaultDensity;
  });
  const [columnMenu, setColumnMenu] = useState<ColumnMenuState | null>(null);
  const [headerFilterMenu, setHeaderFilterMenu] =
    useState<ColumnMenuState | null>(null);
  const preferencesSheet = useMediaQuery(belowBreakpoint("sm"));
  const [textFilters, setTextFilters] = useState<Record<string, string>>({});
  const [multiFilters, setMultiFilters] = useState<
    Record<string, Record<string, FilterBarMultiFilterMode>>
  >({});
  const [numberFilters, setNumberFilters] = useState<Record<string, FilterBarDurationValue>>({});
  const effectiveNumberFilters = boundedFilters ?? numberFilters;
  const changeNumberFilter = (key: string, next: FilterBarDurationValue) => {
    const updated = updateNumberFilterValue(effectiveNumberFilters, key, next);
    if (boundedFilters) onBoundedFiltersChange?.(updated);
    else setNumberFilters(updated);
  };
  const [localExpandedRows, setLocalExpandedRows] = useState<Record<string, boolean>>({});
  const [detailRow, setDetailRow] = useState<InternalRow<T> | null>(null);
  const [localGroupingMode, setLocalGroupingMode] = useState<
    string | undefined
  >(defaultGroupingMode);
  const [localGlobalFilter, setLocalGlobalFilter] = useState("");
  const [timeRangeFilter, setTimeRangeFilter] = useState<{
    from: string;
    to: string;
  }>(() => {
    const seed = columns.find(
      (column) => column.kind === "timestamp" && column.timestamp?.defaultRange,
    );
    return {
      from: seed?.timestamp?.defaultRange?.from ?? "",
      to: seed?.timestamp?.defaultRange?.to ?? "",
    };
  });

  useEffect(() => {
    setColumnWidths((current) => {
      const stored = persistColumnWidths
        ? readStoredColumnWidths(resolvedColumnResizeStorageKey, columns)
        : {};
      const next = pruneColumnWidths({ ...stored, ...current }, columns);
      return sameColumnWidths(current, next) ? current : next;
    });
  }, [
    columnKeysSignature,
    persistColumnWidths,
    resolvedColumnResizeStorageKey,
  ]);

  useEffect(() => {
    if (!persistColumnWidths) return;
    writeStoredColumnWidths(resolvedColumnResizeStorageKey, columnWidths);
  }, [columnWidths, persistColumnWidths, resolvedColumnResizeStorageKey]);

  useEffect(() => {
    setHiddenColumns((current) => {
      const stored = persistColumnVisibility
        ? readStoredHiddenColumns(
            resolvedColumnVisibilityStorageKey,
            columns,
            defaultHiddenColumns,
          )
        : {};
      const next = pruneHiddenColumns(
        { ...stored, ...current },
        columns,
        defaultHiddenColumns,
      );
      return sameHiddenColumns(current, next) ? current : next;
    });
  }, [
    columnKeysSignature,
    defaultHiddenColumns,
    persistColumnVisibility,
    resolvedColumnVisibilityStorageKey,
  ]);

  useEffect(() => {
    if (!persistColumnVisibility) return;
    writeStoredHiddenColumns(
      resolvedColumnVisibilityStorageKey,
      hiddenColumns,
      defaultHiddenColumns,
    );
  }, [
    defaultHiddenColumns,
    hiddenColumns,
    persistColumnVisibility,
    resolvedColumnVisibilityStorageKey,
  ]);

  useEffect(() => {
    if (densityControlled) return;
    setLocalDensityOverride(
      persistDensity
        ? (readStoredDensityOverride(resolvedDensityStorageKey) ??
            defaultDensity)
        : defaultDensity,
    );
  }, [
    defaultDensity,
    densityControlled,
    persistDensity,
    resolvedDensityStorageKey,
  ]);

  useEffect(() => {
    if (densityControlled || !persistDensity) return;
    writeStoredDensityOverride(resolvedDensityStorageKey, localDensityOverride);
  }, [
    densityControlled,
    localDensityOverride,
    persistDensity,
    resolvedDensityStorageKey,
  ]);

  const closeFloatingMenus = useCallback(() => {
    setColumnMenu(null);
    setHeaderFilterMenu(null);
  }, []);

  // While the column menu is a mobile sheet, the Modal it renders into owns its
  // own Escape handling and outside-tap dismissal — layering this closer on top
  // would race it and can close the sheet before Modal's own focus trap settles.
  const columnMenuIsSheet = Boolean(columnMenu) && preferencesSheet;

  useEscapeLayer(
    Boolean(columnMenu || headerFilterMenu),
    closeFloatingMenus,
    !columnMenuIsSheet,
  );

  useEffect(() => {
    if (!columnMenu && !headerFilterMenu) return;
    if (columnMenuIsSheet) return;
    document.addEventListener("click", closeFloatingMenus);
    return () => {
      document.removeEventListener("click", closeFloatingMenus);
    };
  }, [closeFloatingMenus, columnMenu, columnMenuIsSheet, headerFilterMenu]);

  const rows = useMemo<InternalRow<T>[]>(
    () =>
      data.map((row, index) => ({
        id: getRowId?.(row, index) ?? String(index),
        row,
      })),
    [data, getRowId],
  );

  const timestampFormats = useMemo<Record<string, TimestampFormat>>(() => {
    const out: Record<string, TimestampFormat> = {};
    for (const column of columns) {
      if (column.kind !== "timestamp") continue;
      const dates: Date[] = [];
      for (const row of data) {
        const raw = resolveColumnValue(row, column);
        const parsed = parseTimestamp(raw);
        if (parsed) dates.push(parsed);
      }
      const dataFormat = chooseTimestampFormat(dates);
      out[column.key] = modeToFormat(
        column.timestamp?.mode ?? "auto",
        dataFormat,
      );
    }
    return out;
  }, [columns, data]);

  const effectiveColumns = useMemo<DataTableColumn<T>[]>(
    () =>
      columns.map((column) =>
        applyKindDefaults<T>(column, timestampFormats[column.key]),
      ),
    [columns, timestampFormats],
  );
  for (const key of Object.keys(summaryRow?.cells ?? {})) {
    if (!effectiveColumns.some((column) => column.key === key)) {
      throw new Error(
        `DataTable summaryRow has a cell for "${key}" but no column has that key`,
      );
    }
  }
  const activeGroupingModeValue =
    groupingMode ??
    localGroupingMode ??
    defaultGroupingMode ??
    groupingModes?.[0]?.value;
  const activeGroupingMode = groupingModes?.find(
    (mode) => mode.value === activeGroupingModeValue,
  );
  const effectiveGrouping = useMemo<DataTableGrouping<T> | undefined>(() => {
    if (!activeGroupingMode) return grouping;
    if (activeGroupingMode.type === "none") return undefined;
    if (activeGroupingMode.type === "custom") return activeGroupingMode;

    const column = effectiveColumns.find(
      (candidate) => candidate.key === activeGroupingMode.columnKey,
    );
    if (!column) {
      throw new Error(
        `DataTable grouping mode "${activeGroupingMode.value}" references missing column "${activeGroupingMode.columnKey}"`,
      );
    }
    return {
      ...activeGroupingMode,
      getGroupKey: (row) => dataTableGroupKey(resolveColumnValue(row, column)),
      // `emptyGroupLabel` is a header label, never a key — resolving it here
      // keeps rows with no value apart from rows whose value happens to read
      // like the label.
      getGroupLabel: (key, rows) => {
        const custom = activeGroupingMode.getGroupLabel?.(key, rows);
        return custom !== undefined
          ? custom
          : dataTableGroupLabel(key, activeGroupingMode.emptyGroupLabel);
      },
    };
  }, [activeGroupingMode, effectiveColumns, grouping]);

  const visibleColumns = useMemo(() => {
    if (!hideableColumns) return effectiveColumns;
    const next = effectiveColumns.filter(
      (column) => !hiddenColumns[column.key],
    );
    return next.length > 0 ? next : effectiveColumns;
  }, [effectiveColumns, hiddenColumns, hideableColumns]);

  const hideableColumnCount = useMemo(
    () => effectiveColumns.filter(isColumnHideable).length,
    [effectiveColumns],
  );

  const visibleHideableColumnCount = useMemo(
    () => visibleColumns.filter(isColumnHideable).length,
    [visibleColumns],
  );

  const showColumnVisibilityControl =
    !renderCard && hideableColumns && hideableColumnCount > 1;
  const resolvedShowDensityControl =
    showDensityControl ?? showColumnVisibilityControl;
  // A list has no headers to click, so its sort lives in the preferences menu.
  const listSortColumns = listMode
    ? effectiveColumns.filter((column) => column.sortable !== false)
    : [];
  const hasMenuActions =
    Boolean(menuActions && menuActions.length > 0) || listSortColumns.length > 0;
  const showTablePreferencesControl =
    showColumnVisibilityControl ||
    resolvedShowDensityControl ||
    showThemeControl ||
    hasMenuActions;
  const densityOverride = densityControlled ? density : localDensityOverride;

  // The first kind:"timestamp" column (with autoRangeFilter not disabled) owns
  // the FilterBar's trailing range slot — filled either by the column's own
  // server filter or, when nothing backs it, by a locally narrowed picker.
  const rangeCapableColumn = useMemo(
    () =>
      effectiveColumns.find(
        (column) =>
          column.kind === "timestamp" &&
          column.filterable !== false &&
          column.timestamp?.autoRangeFilter !== false,
      ) ?? null,
    [effectiveColumns],
  );
  // The auto range narrows rows here, so it only mounts where DataTable owns
  // filtering. On a source-filtered table the picker would re-filter rows the
  // source already answered with — and the timestamp cell it reads is often a
  // rendered node rather than a value, so it would silently empty the table.
  const timeRangeColumn = useMemo(() => {
    if (
      !autoFilter ||
      manualFilter ||
      externalTimeRange ||
      filterBarProps?.timeRange
    ) {
      return null;
    }
    return rangeCapableColumn;
  }, [
    autoFilter,
    externalTimeRange,
    filterBarProps?.timeRange,
    manualFilter,
    rangeCapableColumn,
  ]);

  const filterableColumns = useMemo(
    () =>
      effectiveColumns.filter((column) => {
        if (column.filterable === false) return false;
        // Timestamp columns are filtered through the time-range picker, not
        // a per-column text/multi filter. Skip them in auto-filter generation.
        if (column.kind === "timestamp") return false;
        return true;
      }),
    [effectiveColumns],
  );

  const generatedFilters = useMemo<GeneratedFilter<T>[]>(() => {
    if (!autoFilter) return [];

    return filterableColumns.map((column) => {
      const numberBounds = getNumericFilterBounds(rows, column);
      if (column.filterKind || numberBounds) {
        return {
          column,
          kind: column.filterKind ?? ("number" as const),
          options: [],
          ...(numberBounds ? { numberBounds } : {}),
        };
      }

      const values = new Set<string>();

      for (const record of rows) {
        for (const token of getFilterTokens(record.row, column)) {
          if (token) values.add(token);
        }
      }

      const options = Array.from(values)
        .sort((left, right) =>
          left.localeCompare(right, undefined, { numeric: true }),
        )
        .map((value) => ({ value, label: value }));

      // Tag columns naturally have higher cardinality (e.g. infra labels);
      // we let the multi-filter scale to 50 distinct values before falling
      // back to free-text search.
      const multiCap = column.kind === "tags" ? 50 : 20;

      const fitsMulti = options.length >= 2 && options.length <= multiCap;

      // For tag columns we group tokens by their key so the filter renders
      // as a two-level submenu (env → prod/staging, tier → edge/core, …).
      // Falls back to a flat multi when there's only one key (or none).
      if (column.kind === "tags" && fitsMulti) {
        const separator = column.tags?.separator ?? "=";
        const groups = groupTagOptions(options, separator);
        if (groups.length >= 2) {
          return {
            column,
            kind: "nested-multi" as const,
            options,
            groups,
          };
        }
      }

      return {
        column,
        kind: fitsMulti ? "multi" : "text",
        options,
      };
    });
  }, [autoFilter, filterableColumns, rows]);

  // For every multi / nested-multi column (which includes kind:"tags"), expose a
  // TagActions value backed by this table's multiFilters slot. The + / − icons in
  // tag cells and in expanded-row details mutate the same Record<token, mode>
  // shape the filter-bar dropdown uses, so the existing filter pipeline picks up
  // the change. Built from generatedFilters so it stays in lockstep with
  // pruneMultiFilterState (only multi/nested-multi columns honor multiFilters).
  const filterActionsByColumn = useMemo(() => {
    const out: Record<string, TagActionsContextValue> = {};
    for (const filter of generatedFilters) {
      if (filter.kind !== "multi" && filter.kind !== "nested-multi") continue;
      const columnKey = filter.column.key;
      const current = (multiFilters[columnKey] ?? {}) as Record<
        string,
        TagFilterMode
      >;
      const handler = (next: Record<string, TagFilterMode>) =>
        setMultiFilters((state) => updateFilterRecord(state, columnKey, next));
      out[columnKey] = tagActionsFromRecord(current, handler);
    }
    if (!onCellFilterChange) return out;
    for (const [key, modes] of Object.entries(cellFilters ?? {})) {
      out[key] ??= {
        getMode: (value) => modes[value] ?? "neutral",
        toggleInclude: (value) => onCellFilterChange({ key, value, mode: modes[value] === "include" ? undefined : "include" }),
        toggleExclude: (value) => onCellFilterChange({ key, value, mode: modes[value] === "exclude" ? undefined : "exclude" }),
      };
    }
    return out;
  }, [generatedFilters, multiFilters, cellFilters, onCellFilterChange]);

  useEffect(() => {
    setTextFilters((current) =>
      pruneTextFilterState(current, generatedFilters),
    );
    setMultiFilters((current) =>
      pruneMultiFilterState(current, generatedFilters),
    );
    setNumberFilters((current) =>
      pruneNumberFilterState(current, generatedFilters),
    );
  }, [generatedFilters]);

  const globalFilterControlled = globalFilter !== undefined;
  const effectiveGlobalFilter = globalFilterControlled
    ? globalFilter
    : localGlobalFilter;
  const setEffectiveGlobalFilter = globalFilterControlled
    ? (onGlobalFilterChange ?? (() => {}))
    : setLocalGlobalFilter;
  const nativeFilters = useMemo<FilterBarFilter[]>(
    () =>
      generatedFilters.map((filter): FilterBarFilter => {
        const columnKey = filter.column.key;
        if (filter.kind === "multi") {
          return {
            key: columnKey,
            kind: "multi",
            label: labelText(filter.column),
            value: multiFilters[columnKey] ?? {},
            onChange: (next) =>
              setMultiFilters((current) =>
                updateFilterRecord(current, columnKey, next),
              ),
            options: filter.options,
          };
        }
        if (filter.kind === "nested-multi") {
          return {
            key: columnKey,
            kind: "nested-multi",
            label: labelText(filter.column),
            value: multiFilters[columnKey] ?? {},
            onChange: (next) =>
              setMultiFilters((current) =>
                updateFilterRecord(current, columnKey, next),
              ),
            groups: filter.groups ?? [],
          };
        }
        if (filter.kind === "number" || filter.kind === "duration") {
          if (filter.kind === "duration") {
            return {
              key: columnKey,
              kind: "duration",
              label: labelText(filter.column),
              unit: filter.column.filterUnit ?? "ms",
              value: effectiveNumberFilters[columnKey] ?? {},
              onChange: (next: FilterBarDurationValue) => changeNumberFilter(columnKey, next),
            };
          }
          const numberFilter: Extract<FilterBarFilter, { kind: "number" }> = {
            key: columnKey,
            kind: "number",
            label: labelText(filter.column),
            value: effectiveNumberFilters[columnKey] ?? {},
            onChange: (next: FilterBarNumberValue) => changeNumberFilter(columnKey, next),
            ...(filter.column.numberUnit ? { unit: filter.column.numberUnit } : {}),
          };
          if (filter.numberBounds?.min !== undefined) {
            numberFilter.domainMin = filter.numberBounds.min;
          }
          if (filter.numberBounds?.max !== undefined) {
            numberFilter.domainMax = filter.numberBounds.max;
          }
          if (filter.numberBounds?.step !== undefined) {
            numberFilter.step = filter.numberBounds.step;
          }
          return numberFilter;
        }
        return {
          key: columnKey,
          kind: "text",
          label: labelText(filter.column),
          value: textFilters[columnKey] ?? "",
          onChange: (next: string) =>
            setTextFilters((current) =>
              updateFilterValue(current, columnKey, next),
            ),
        };
      }),
    [generatedFilters, multiFilters, effectiveNumberFilters, textFilters],
  );
  const serverFilterByKey = useMemo(
    () =>
      new Map((externalFilters ?? []).map((filter) => [filter.key, filter])),
    [externalFilters],
  );
  // The timestamp column's own bound, when the caller supplies one, IS the
  // bar's range — so it is hoisted out of the filter list into the trailing
  // slot. Leaving it among the chips and mounting the column-derived picker
  // beside it would put two controls on one filter, and only one of them
  // reaches the source.
  //
  // Keyed on the FilterBar kind rather than any upstream control name: a
  // whole-day bound ("day-range" on the wire) is normalized to the same
  // "date-range" kind with timeEnabled off, and belongs in the same slot.
  const serverTimeRangeFilter = useMemo(() => {
    const key = rangeCapableColumn?.filterKey;
    const filter = key ? serverFilterByKey.get(key) : undefined;
    return filter?.kind === "date-range" ? filter : null;
  }, [rangeCapableColumn, serverFilterByKey]);
  // A header filter button comes from whichever pipeline owns the column:
  // autoFilter's generated filter (keyed by column.key) or a caller-supplied
  // server filter bound through the column's `filterKey` — the same key
  // `cellFilters` is already indexed by, so the include/exclude cell actions
  // and the header popover address one filter rather than two.
  const headerFilterByColumn = useMemo(() => {
    const bound = new Map<string, FilterBarFilter>();
    for (const column of effectiveColumns) {
      const native = nativeFilters.find((filter) => filter.key === column.key);
      if (native) {
        bound.set(column.key, native);
        continue;
      }
      const server = column.filterKey
        ? serverFilterByKey.get(column.filterKey)
        : undefined;
      // The hoisted range is rendered as a range in this column's header, not
      // as a chip, so it must not be bound here as well.
      if (server && server !== serverTimeRangeFilter)
        bound.set(column.key, server);
    }
    return bound;
  }, [
    effectiveColumns,
    nativeFilters,
    serverFilterByKey,
    serverTimeRangeFilter,
  ]);
  const hasCustomFilterBarContent = Boolean(
    filterBarProps?.leading ||
    filterBarProps?.children ||
    filterBarProps?.trailing ||
    filterBarProps?.timeRange ||
    filterBarProps?.dateRange,
  );
  const autoTimeRange = useMemo<FilterBarRangeProps | null>(() => {
    if (!timeRangeColumn) return null;
    const next: FilterBarRangeProps = {
      from: timeRangeFilter.from,
      to: timeRangeFilter.to,
      onApply: (from, to) => setTimeRangeFilter({ from, to }),
      presets:
        timeRangeColumn.timestamp?.rangePresets ?? TIMESTAMP_RANGE_PRESETS,
      fromPlaceholder: "now-24h",
      toPlaceholder: "now",
      emptyLabel: "Any time",
    };
    if (timeRangeColumn.timestamp?.timeEnabled !== undefined) {
      next.timeEnabled = timeRangeColumn.timestamp.timeEnabled;
    }
    if (timeRangeColumn.timestamp?.timeZone) {
      next.timeZone = timeRangeColumn.timestamp.timeZone;
    }
    if (timeRangeColumn.timestamp?.timeZones) {
      next.timeZones = timeRangeColumn.timestamp.timeZones;
    }
    return next;
  }, [timeRangeColumn, timeRangeFilter.from, timeRangeFilter.to]);
  // The one range a column owns, and which column's header renders it. The
  // hoisted server bound wins over the local picker; a caller-supplied range
  // belongs to no column and so wins over both, in the bar only.
  const columnTimeRange = useMemo<{
    key: string;
    range: FilterBarRangeProps;
  } | null>(() => {
    if (serverTimeRangeFilter && rangeCapableColumn) {
      return {
        key: rangeCapableColumn.key,
        range: dateRangeFilterProps(serverTimeRangeFilter),
      };
    }
    if (autoTimeRange && timeRangeColumn) {
      return { key: timeRangeColumn.key, range: autoTimeRange };
    }
    return null;
  }, [
    autoTimeRange,
    rangeCapableColumn,
    serverTimeRangeFilter,
    timeRangeColumn,
  ]);
  const barTimeRange = externalTimeRange ?? columnTimeRange?.range ?? null;
  const barFilters = useMemo(() => {
    const external = (externalFilters ?? []).filter(
      (filter) => filter !== serverTimeRangeFilter,
    );
    return external.length > 0
      ? [...external, ...nativeFilters]
      : nativeFilters;
  }, [externalFilters, nativeFilters, serverTimeRangeFilter]);
  // The built-in search narrows rows here, so it mounts by default only where
  // DataTable already owns filtering. An explicit value still wins, which is
  // what lets a source-filtered table search its own page.
  const resolvedShowGlobalFilter = showGlobalFilter ?? autoFilter;
  assertDataTableFilterProps({
    autoFilter,
    manualFilter,
    showGlobalFilter: resolvedShowGlobalFilter,
    globalFilterControlled:
      globalFilter !== undefined || onGlobalFilterChange !== undefined,
    hasExternalSearch: externalSearch !== undefined,
  });
  const showFilterBar =
    resolvedShowGlobalFilter ||
    nativeFilters.length > 0 ||
    !!barTimeRange ||
    !!externalSearch ||
    (externalFilters && externalFilters.length > 0) ||
    hasCustomFilterBarContent ||
    !!groupingModes ||
    showTablePreferencesControl;
  const setDensityOverride = (next: Density | undefined) => {
    if (!densityControlled) setLocalDensityOverride(next);
    onDensityChange?.(next);
  };
  const showHeaderFilterControls =
    showHeaderFilters && (headerFilterByColumn.size > 0 || !!columnTimeRange);

  const filteredRows = useMemo(() => {
    // The source already applied every filter, so applying them again here
    // would narrow rows a second time and show fewer than were asked for.
    if (manualFilter) return rows;
    const globalNeedle = effectiveGlobalFilter.trim().toLowerCase();
    const now = new Date();
    const rangeFromDate = timeRangeColumn
      ? resolveDateMath(timeRangeFilter.from, now)
      : null;
    const rangeToDate = timeRangeColumn
      ? resolveDateMath(timeRangeFilter.to, now)
      : null;
    return rows.filter(({ row }) => {
      if (timeRangeColumn && (rangeFromDate || rangeToDate)) {
        // Through the column, not the raw path: a cell is often a rendered
        // node (clicky results address `cells.<name>` and carry a ClickyNode
        // there), which parses to null and would drop every row.
        const ts = parseTimestamp(getFilterCandidate(row, timeRangeColumn));
        if (!ts) return false;
        if (rangeFromDate && ts.getTime() < rangeFromDate.getTime())
          return false;
        if (rangeToDate && ts.getTime() > rangeToDate.getTime()) return false;
      }

      if (globalNeedle) {
        const haystack = filterableColumns
          .flatMap((column) => getFilterTokens(row, column))
          .join(" ")
          .toLowerCase();

        if (!haystack.includes(globalNeedle)) {
          return false;
        }
      }

      for (const filter of generatedFilters) {
        const tokens = getFilterTokens(row, filter.column);

        if (filter.kind === "text") {
          const needle = (textFilters[filter.column.key] ?? "")
            .trim()
            .toLowerCase();
          if (
            needle &&
            !tokens.some((token) => token.toLowerCase().includes(needle))
          ) {
            return false;
          }
        } else if (filter.kind === "number" || filter.kind === "duration") {
          const range = effectiveNumberFilters[filter.column.key] ?? {};
          const min = boundedOperand(range.min, filter.kind === "duration" ? range.minUnit : undefined, filter.column.filterUnit);
          const max = boundedOperand(range.max, filter.kind === "duration" ? range.maxUnit : undefined, filter.column.filterUnit);
          const hasMin = String(range.min ?? "").trim() !== "";
          const hasMax = String(range.max ?? "").trim() !== "";

          if (hasMin || hasMax) {
            const values = getFilterNumbers(row, filter.column);
            const matches = values.some(
              (value) =>
                (min == null || (range.minOperator === ">" ? value > min : value >= min)) &&
                (max == null || (range.maxOperator === "<" ? value < max : value <= max)),
            );

            if (!matches) {
              return false;
            }
          }
        } else {
          const selected = multiFilters[filter.column.key] ?? {};
          const include = Object.entries(selected)
            .filter(([, mode]) => mode === "include")
            .map(([value]) => value);
          const exclude = Object.entries(selected)
            .filter(([, mode]) => mode === "exclude")
            .map(([value]) => value);

          if (
            include.length > 0 &&
            !tokens.some((token) => include.includes(token))
          ) {
            return false;
          }

          if (
            exclude.length > 0 &&
            tokens.some((token) => exclude.includes(token))
          ) {
            return false;
          }
        }
      }

      return true;
    });
  }, [
    effectiveGlobalFilter,
    filterableColumns,
    generatedFilters,
    manualFilter,
    multiFilters,
    effectiveNumberFilters,
    rows,
    textFilters,
    timeRangeColumn,
    timeRangeFilter.from,
    timeRangeFilter.to,
  ]);

  const sortResolvers = useMemo(
    () =>
      Object.fromEntries(
        effectiveColumns.map((column) => [
          column.key,
          (record: InternalRow<T>) => getSortValue(record.row, column),
        ]),
      ) as Record<string, (record: InternalRow<T>) => unknown>,
    [effectiveColumns],
  );

  const { renderLink, navigate } = useRouter();

  const { sorted, sort, toggle } = useSort(filteredRows, {
    defaultDir: defaultSort?.dir ?? "asc",
    manual: manualSort,
    resolvers: sortResolvers,
    ...(controlledSort !== undefined ? { sort: controlledSort } : {}),
    ...(onSortChange ? { onSortChange } : {}),
    ...(defaultSort?.key ? { defaultKey: defaultSort.key } : {}),
  });

  // Sorting one page of a server-paged result reorders that page and nothing
  // else, which reads as a sort of the whole table and is not one. Under server
  // paging the header therefore goes inert unless the caller wired the sort
  // through to the server, where the whole result set actually lives.
  //
  // Unless there is no other page. A single page holds the entire result, so
  // sorting it is sorting the table and the objection does not apply. Infinite
  // scroll is the same question asked of the run so far: rows still to be
  // fetched are rows this sort would not have seen.
  const pageLocalSort =
    !!pagination &&
    !onSortChange &&
    !(isSinglePage(pagination, data.length) && !infinite?.hasMore);

  const preferencesMenuActions: DataTableMenuAction[] = [
    ...listSortColumns.map((column) => {
      const active = sort?.key === column.key;
      return {
        id: `sort:${column.key}`,
        label: labelText(column),
        section: "Sort by",
        ...(active
          ? {
              icon: sort.dir === "asc" ? UiArrowUp : UiArrowDown,
              iconClassName: "text-primary",
              description: sort.dir === "asc" ? "Ascending" : "Descending",
            }
          : {}),
        ...(pageLocalSort ? { disabled: true } : {}),
        onSelect: () => toggle(column.key),
      };
    }),
    ...(menuActions ?? []),
  ];

  // Every row the filters left is rendered — virtualization (below) decides
  // which of them reach the DOM, and it holds no window state of its own.
  //
  // This used to be a `clientReveal` batch window kept in `useState` and reset
  // by an effect keyed on `sorted`'s array identity. With `manualSort`/
  // `manualFilter` that identity is the caller's `data` prop, so a parent that
  // rebuilt its rows array — even with identical contents — silently threw away
  // every row past the first batch and made the reader scroll for them again.
  const visibleSorted = sorted;

  // Server-driven infinite scroll: unlike a DOM window it is not gated on
  // `pagination` — a table paging the server is precisely the one that has more
  // to fetch — and it has nothing to reset, because the caller owns the
  // accumulation and it only ever grows.
  const requestMoreRows = useInfiniteRows(infinite, data.length);
  const infiniteObserver = useRef<IntersectionObserver | null>(null);
  const sentinelActive = !!infinite && infinite.hasMore;
  // The sentinel names what it is waiting on: it sits idle until the reader
  // reaches it, and announcing a fetch that has not started reads as a table
  // that is permanently busy.
  const sentinelLabel = infinite?.loading
    ? "Loading more…"
    : "Scroll to load more…";
  const selectedRowIDs = useMemo(
    () => new Set(rowSelection?.selectedRowIds ?? []),
    [rowSelection?.selectedRowIds],
  );
  const selectableVisibleRows = useMemo(
    () =>
      visibleSorted.filter(
        (record) => rowSelection?.isRowSelectable?.(record.row) ?? true,
      ),
    [rowSelection, visibleSorted],
  );
  const selectAllEnabled = rowSelection?.selectAll !== false;
  const selectAllPages = rowSelection?.selectAllPages;
  if (!selectAllEnabled && selectAllPages) {
    throw new Error(
      "DataTable rowSelection sets selectAll: false and selectAllPages; selecting across pages needs select-all",
    );
  }
  const selectAllScopes = useMemo(
    () =>
      (selectAllPages?.scopes ?? []).flatMap((scope) => {
        const total = scope.total ?? pagination?.total;
        return total != null ? [{ ...scope, total }] : [];
      }),
    [pagination?.total, selectAllPages?.scopes],
  );
  const selectedScope = selectAllPages?.selectedScopeId
    ? selectAllScopes.find(
        (scope) => scope.id === selectAllPages.selectedScopeId,
      )
    : undefined;
  if (selectAllPages?.selectedScopeId && !selectedScope) {
    throw new Error(
      `Selected table scope ${selectAllPages.selectedScopeId} is not present in selectAllPages.scopes`,
    );
  }
  const selectedVisibleCount = selectedScope
    ? selectableVisibleRows.length
    : selectableVisibleRows.filter((record) => selectedRowIDs.has(record.id))
        .length;
  const allVisibleSelected =
    selectableVisibleRows.length > 0 &&
    selectedVisibleCount === selectableVisibleRows.length;
  const someVisibleSelected =
    !selectedScope && selectedVisibleCount > 0 && !allVisibleSelected;
  const selectAllRef = useRef<HTMLInputElement>(null);
  // Scopes resolved against the pager, then read as a ladder: the sentence
  // measures the selection against the widest scope, and the button offers the
  // narrowest one the selection has not covered yet.
  const widestScope = selectAllScopes[selectAllScopes.length - 1];
  // The offer waits until the whole page is selected: "select all 3,706" beside
  // three ticked rows invites a click nobody meant to make. The count itself
  // shows for any selection, so the actions never have to restate it.
  const nextScope =
    allVisibleSelected && !selectedScope
      ? selectAllScopes.find((scope) => scope.total > selectedRowIDs.size)
      : undefined;
  const showSelectionScope =
    !!widestScope && (!!selectedScope || selectedRowIDs.size > 0);

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const notifySelection = useCallback(
    (nextIDs: Set<string>) => {
      if (!rowSelection) return;
      rowSelection.onSelectionChange(
        Array.from(nextIDs),
        rows
          .filter((record) => nextIDs.has(record.id))
          .map((record) => record.row),
      );
    },
    [rowSelection, rows],
  );

  const toggleRowSelection = useCallback(
    (record: InternalRow<T>) => {
      if (!rowSelection || selectedScope) return;
      if (rowSelection.isRowSelectable?.(record.row) === false) return;
      const next = new Set(selectedRowIDs);
      if (next.has(record.id)) next.delete(record.id);
      else next.add(record.id);
      notifySelection(next);
    },
    [notifySelection, rowSelection, selectedRowIDs, selectedScope],
  );

  const toggleVisibleSelection = useCallback(() => {
    if (!rowSelection || selectedScope) return;
    const next = new Set(selectedRowIDs);
    if (allVisibleSelected) {
      for (const record of selectableVisibleRows) next.delete(record.id);
    } else {
      for (const record of selectableVisibleRows) next.add(record.id);
    }
    notifySelection(next);
  }, [
    allVisibleSelected,
    notifySelection,
    rowSelection,
    selectableVisibleRows,
    selectedRowIDs,
    selectedScope,
  ]);

  const selectionContext = useMemo<DataTableSelectionContext<T> | null>(() => {
    if (!rowSelection || (!selectedScope && selectedRowIDs.size === 0))
      return null;
    return {
      // The ids are the caller's, not the page's. A cross-page selection covers
      // rows this table never fetched, and an action about to say what it will
      // touch needs all of them; `selectedRows` is only the ones on hand.
      // Filtering the ids down to loaded rows instead would make the whole
      // cluster vanish at the moment the selection got big enough to matter.
      selectedRowIds: Array.from(selectedRowIDs),
      selectedRows: selectedScope
        ? selectableVisibleRows.map((record) => record.row)
        : rows
            .filter((record) => selectedRowIDs.has(record.id))
            .map((record) => record.row),
      ...(selectedScope
        ? {
            selectedScope: {
              id: selectedScope.id!,
              total: selectedScope.total,
            },
          }
        : {}),
      clearSelection: () => notifySelection(new Set()),
    };
  }, [
    notifySelection,
    rowSelection,
    rows,
    selectableVisibleRows,
    selectedRowIDs,
    selectedScope,
  ]);

  // The render-prop form keeps its own path: it is the caller's markup, and the
  // table has nothing to add to it.
  const selectionBar = useMemo(() => {
    if (!selectionContext || typeof selectionActions !== "function")
      return null;
    return selectionActions(selectionContext);
  }, [selectionActions, selectionContext]);

  const descriptorSelectionActions = Array.isArray(selectionActions)
    ? selectionActions
    : null;

  // Requiring the descriptor form is what makes the takeover safe to default
  // on for anyone who asks for it: a table with only `selectAllPages`, and
  // every render-prop caller, keeps the toolbar placement untouched.
  const selectionTakeover =
    error == null &&
    selectionBarPlacement === "takeover" &&
    !!selectionContext &&
    !!descriptorSelectionActions;

  if (selectionBarPlacement === false && selectionActions !== undefined) {
    throw new Error(
      "DataTable: selectionBar={false} renders no bulk cluster, so it cannot be combined with selectionActions; mount a SelectionActionBar in the host instead",
    );
  }

  const selectionCluster =
    selectionBarPlacement === false ? null : selectionContext && descriptorSelectionActions ? (
      <SelectionActionBar
        actions={descriptorSelectionActions}
        context={selectionContext}
        // The scope notice already carries the count and the Clear; two of each
        // in one row reads as two selections.
        showCount={!showSelectionScope}
        className="flex flex-wrap items-center gap-density-2"
      />
    ) : (
      selectionBar
    );

  const renderedFooter =
    error != null
      ? null
      : footer !== undefined
        ? typeof footer === "function"
          ? footer({
              visibleRowCount: sorted.length,
              totalRowCount: data.length,
              loading,
            })
          : footer
        : pagination
          ? null
          : loading && sorted.length === 0
            ? loadingMessage
            : `${sorted.length} of ${data.length} row${data.length === 1 ? "" : "s"}`;

  const [collapseStateByMode, setCollapseStateByMode] = useState<
    Record<string, GroupCollapseState>
  >({});
  const collapseStateKey = activeGroupingMode
    ? `mode:${activeGroupingMode.value}`
    : "fixed";
  const collapseState = collapseStateByMode[collapseStateKey];
  const groups = useMemo(() => {
    if (!effectiveGrouping) return null;
    const buckets = groupRecords(visibleSorted, (record) =>
      effectiveGrouping.getGroupKey(record.row),
    );
    const resolved = buckets.map((bucket) => ({
      key: bucket.key,
      records: bucket.rows,
      rows: bucket.rows.map((record) => record.row),
    }));
    if (effectiveGrouping.compareGroups) {
      resolved.sort((a, b) => effectiveGrouping.compareGroups!(a, b));
    }
    return resolved.map((group) => ({
      ...group,
      label:
        effectiveGrouping.getGroupLabel?.(group.key, group.rows) ?? group.key,
      meta: effectiveGrouping.getGroupMeta?.(group.key, group.rows),
      collapsed:
        collapseState?.groups[group.key] ??
        collapseState?.all ??
        isGroupCollapsedByDefault(group, effectiveGrouping.defaultCollapsed),
    }));
  }, [collapseState, effectiveGrouping, visibleSorted]);

  const hasGroups = !!groups?.length;
  const allGroupsExpanded =
    hasGroups && groups.every((group) => !group.collapsed);
  const allGroupsCollapsed =
    hasGroups && groups.every((group) => group.collapsed);
  const setAllGroupsCollapsed = (collapsed: boolean) => {
    setCollapseStateByMode((current) => ({
      ...current,
      [collapseStateKey]: { all: collapsed, groups: {} },
    }));
  };
  // The selection cluster rides in the toolbar beside the table menu: it is
  // about the rows in this table, and a reader who has just ticked a box is
  // already looking at the top of it. Scope first, then the caller's actions,
  // then the table's own controls.
  const selectionToolbar =
    !selectionTakeover &&
    error == null &&
    (showSelectionScope || selectionCluster) ? (
      <div
        data-testid="data-table-selection-actions"
        className="flex flex-wrap items-center gap-density-2"
      >
        {showSelectionScope && widestScope ? (
          <SelectionScopeNotice
            noun={selectAllPages?.noun ?? "rows"}
            {...(selectAllPages?.loading ? { loading: true } : {})}
            total={widestScope.total}
            selectedCount={selectedScope?.total ?? selectedRowIDs.size}
            {...(nextScope ? { nextScope } : {})}
            onClear={() => notifySelection(new Set())}
          />
        ) : null}
        {selectionCluster}
      </div>
    ) : null;
  // The table's own view controls — grouping, columns, and whatever the caller
  // put in `trailing` (the fullscreen button among them). They follow the bar
  // into a takeover rather than being hidden with the filters: regrouping does
  // not invalidate an id-keyed selection, and losing fullscreen the moment a
  // box is ticked is a regression, not a simplification. It is the *filters*
  // that go quiet, because those are what would change what "select all
  // matching" means underneath the reader.
  const tableControls =
    filterBarProps?.trailing || groupingModes || showTablePreferencesControl ? (
      <>
        {filterBarProps?.trailing}
        {groupingModes ? (
          <DataTableGroupingControls
            modes={groupingModes}
            value={activeGroupingModeValue!}
            hasGroups={hasGroups}
            allExpanded={allGroupsExpanded}
            allCollapsed={allGroupsCollapsed}
            onModeChange={(value) => {
              if (groupingMode === undefined) setLocalGroupingMode(value);
              onGroupingModeChange?.(value);
            }}
            onExpandAll={() => setAllGroupsCollapsed(false)}
            onCollapseAll={() => setAllGroupsCollapsed(true)}
          />
        ) : null}
        {showTablePreferencesControl ? (
          <ColumnVisibilityTrigger
            opensSheet={preferencesSheet}
            onOpen={(event) => setColumnMenu(menuStateFromTrigger(event))}
          />
        ) : null}
      </>
    ) : undefined;

  const filterBarTrailing =
    selectionToolbar || tableControls ? (
      <>
        {selectionToolbar}
        {tableControls}
      </>
    ) : undefined;

  // The bar that stands in for the filter row while a selection exists. It
  // carries the table's view controls at its far end, so the takeover costs
  // the reader nothing but the filters.
  const selectionBarNode = selectionTakeover ? (
    <div
      data-testid="data-table-selection-actions"
      className="flex min-w-0 flex-1 flex-wrap items-center gap-density-2"
    >
      {showSelectionScope && widestScope ? (
        <SelectionScopeNotice
          noun={selectAllPages?.noun ?? "rows"}
          {...(selectAllPages?.loading ? { loading: true } : {})}
          total={widestScope.total}
          selectedCount={selectedScope?.total ?? selectedRowIDs.size}
          {...(nextScope ? { nextScope } : {})}
          onClear={() => notifySelection(new Set())}
        />
      ) : null}
      <SelectionActionBar
        actions={descriptorSelectionActions!}
        context={selectionContext!}
        showCount={!showSelectionScope}
        className="flex flex-wrap items-center gap-density-2"
      />
      {tableControls ? (
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
          {tableControls}
        </div>
      ) : null}
    </div>
  ) : null;

  // Group headers, data rows and inline expansions share one flat stream so the
  // <tbody> keeps a single row renderer whether or not grouping is on — and so
  // the virtualizer has one index space covering every <tr> it must measure.
  //
  // `renderExpandedRow` runs here only for rows that are actually expanded
  // (usually none or one). The rows' own `expandable` flag still calls it inside
  // the render loop, which under virtualization means only the rows on screen.
  const rowStream = useMemo<Array<RowStreamItem<T>>>(() => {
    const withExpansion = (record: InternalRow<T>): RowStreamItem<T>[] => {
      const row = { kind: "row", record } as const;
      const expanded = expandedRowIds
        ? expandedRowIds.includes(record.id)
        : localExpandedRows[record.id];
      if (detailStyle !== "row" || !renderExpandedRow || !expanded) {
        return [row];
      }
      const content = renderExpandedRow(record.row, {
        columns: effectiveColumns,
        visibleColumns,
        filterActionsByColumn,
      });
      return content ? [row, { kind: "expansion", record, content }] : [row];
    };
    if (!groups) {
      return visibleSorted.flatMap(withExpansion);
    }
    return groups.flatMap((group) => [
      { kind: "group", group } as const,
      ...(group.collapsed ? [] : group.records.flatMap(withExpansion)),
    ]);
  }, [
    groups,
    visibleSorted,
    detailStyle,
    renderExpandedRow,
    expandedRowIds,
    localExpandedRows,
    effectiveColumns,
    visibleColumns,
    filterActionsByColumn,
  ]);

  // Stable per-item keys. The virtualizer caches a measured height per key, so
  // these are what let a row keep its height across a re-sort or a re-filter —
  // and what makes a same-content-new-identity `data` array cost nothing.
  const virtualItemKey = useCallback(
    (index: number) => {
      const item = rowStream[index];
      if (!item) return `row:${index}`;
      if (item.kind === "group") return `group:${item.group.key}`;
      if (item.kind === "expansion") return `expand:${item.record.id}`;
      return `row:${item.record.id}`;
    },
    [rowStream],
  );

  const virtualOptions = useMemo(
    () => resolveVirtualizeOptions(virtualize),
    [virtualize],
  );
  const virtual = useDataTableVirtual({
    count: rowStream.length,
    options: virtualOptions,
    getItemKey: virtualItemKey,
  });

  // Under `table-auto` a column is as wide as the widest cell *currently in the
  // DOM* — so a virtualized table would resize its columns continuously as you
  // scroll a new window into view. Measure the header once, pin those widths,
  // and switch to `table-fixed` so later windows cannot move them.
  //
  // Kept apart from `columnWidths` on purpose: that state is the reader's own
  // resizing and is persisted to storage. These are derived and must never be.
  const [pinnedColumnWidths, setPinnedColumnWidths] = useState<
    Record<string, number>
  >({});
  const headRowRef = useRef<HTMLTableRowElement | null>(null);
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(null);
  const tableColumnCount = renderCard
    ? 1
    : (listMode ? 1 : visibleColumns.length) + (rowSelection ? 1 : 0);
  // The row's link is its title, wherever the columns put that.
  const linkColumnKey = (visibleColumns.find((column) => column.listRole === "title") ?? visibleColumns[0])?.key;
  const listRoles = useMemo(
    () => (listMode ? resolveListRoles(visibleColumns) : null),
    [listMode, visibleColumns],
  );
  // Hiding or showing a column changes what width the rest should get, so
  // the pins are keyed on the visible set rather than the declared one.
  const visibleColumnKeysSignature = visibleColumns
    .map((c) => c.key)
    .join(" ");

  // Placeholder rows are as wide as their skeletons, not as the values to come.
  const placeholders = loading && visibleSorted.length === 0;
  useEffect(() => {
    if (!virtualOptions || renderCard || listMode || placeholders) {
      setPinnedColumnWidths({});
      return;
    }
    const measure = () => {
      const headRow = headRowRef.current;
      if (!headRow) return;
      const offset = rowSelection ? 1 : 0;
      const next: Record<string, number> = {};
      visibleColumns.forEach((column, index) => {
        const cell = headRow.cells[index + offset];
        const width = cell?.getBoundingClientRect().width ?? 0;
        if (width > 0) next[column.key] = width;
      });
      if (Object.keys(next).length > 0) setPinnedColumnWidths(next);
    };
    // After paint, so the auto layout has settled on the first window.
    const frame = requestAnimationFrame(measure);
    if (typeof ResizeObserver === "undefined") {
      return () => cancelAnimationFrame(frame);
    }
    // The available width changes what auto layout would have chosen, so a
    // resized container has to re-measure rather than keep stale pins.
    const observer = new ResizeObserver(measure);
    if (headRowRef.current?.parentElement) {
      observer.observe(headRowRef.current.parentElement);
    }
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
    // Density changes cell padding, so it changes the natural widths too.
  }, [virtualOptions, visibleColumnKeysSignature, rowSelection, density, renderCard, listMode, placeholders]);

  // Expanded-row detail spans every column, so on a table wider than its
  // container it would wrap at the table's width and scroll sideways with the
  // columns. Publishing the visible width lets it pin to what the reader sees.
  useEffect(() => {
    if (!scrollElement) return;
    const measure = () =>
      scrollElement.style.setProperty(
        "--dt-viewport-w",
        `${scrollElement.clientWidth}px`,
      );
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(scrollElement);
    return () => observer.disconnect();
  }, [scrollElement]);

  // The virtualizer needs the scroll element during render, before a ref would
  // be attached — hence the state-backed setter — while callers may also have
  // asked for the same node via `scrollContainerRef`. Feed both.
  const composeScrollRef = useCallback(
    (node: HTMLDivElement | null) => {
      virtual.setScrollEl(node);
      setScrollElement(node);
      if (scrollContainerRef) {
        (scrollContainerRef as { current: HTMLDivElement | null }).current =
          node;
      }
    },
    [virtual.setScrollEl, scrollContainerRef],
  );

  // What actually reaches the DOM: every item when the table is not virtualized,
  // otherwise just the window the virtualizer picked. The index is carried
  // alongside because measurement is keyed on it.
  const renderedStream = useMemo(
    () =>
      virtual.enabled
        ? virtual.virtualItems.flatMap((v) => {
            const item = rowStream[v.index];
            return item ? [{ item, index: v.index }] : [];
          })
        : rowStream.map((item, index) => ({ item, index })),
    [virtual.enabled, virtual.virtualItems, rowStream],
  );

  const toggleGroupSelection = useCallback(
    (records: InternalRow<T>[]) => {
      if (!rowSelection || selectedScope) return;
      const selectable = records.filter(
        (record) => rowSelection.isRowSelectable?.(record.row) ?? true,
      );
      const next = new Set(selectedRowIDs);
      const allSelected =
        selectable.length > 0 &&
        selectable.every((record) => next.has(record.id));
      for (const record of selectable) {
        if (allSelected) next.delete(record.id);
        else next.add(record.id);
      }
      notifySelection(next);
    },
    [notifySelection, rowSelection, selectedRowIDs, selectedScope],
  );

  // Asks the caller for the next server page when the end of the list comes into
  // view. The sentinel is the last child of <tbody>, after the bottom spacer, so
  // under virtualization it still marks the true end of the data rather than the
  // end of the window.
  const infiniteSentinelRef = useCallback(
    (node: HTMLTableRowElement | null) => {
      if (infiniteObserver.current) infiniteObserver.current.disconnect();
      if (!node || !sentinelActive) return;
      infiniteObserver.current = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) requestMoreRows();
        },
        { rootMargin: "200px" },
      );
      infiniteObserver.current.observe(node);
    },
    [requestMoreRows, sentinelActive],
  );

  if (renderCard && (renderExpandedRow || rowSelection)) {
    throw new Error("DataTable card rendering cannot be combined with row detail or row selection");
  }

  const startColumnResize = (
    event: ReactMouseEvent<HTMLElement>,
    column: DataTableColumn<T>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const startX = event.clientX;
    const header = event.currentTarget.closest("th");
    const measuredWidth = header?.getBoundingClientRect().width ?? 0;
    const startWidth =
      measuredWidth || columnWidths[column.key] || defaultColumnWidth(column);
    // Measured once per drag, in the font the cells render in (the table's).
    const charWidthPx = charWidthFor(column, header?.closest("table") ?? null);

    const onMove = (moveEvent: MouseEvent) => {
      const nextWidth = clampColumnWidth(
        column,
        startWidth + moveEvent.clientX - startX,
        charWidthPx,
      );
      setColumnWidths((current) => ({
        ...current,
        [column.key]: nextWidth,
      }));
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  };

  const autoFitColumn = (
    event: ReactMouseEvent<HTMLElement>,
    column: DataTableColumn<T>,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    const header = event.currentTarget.closest("th");
    const table = event.currentTarget.closest("table");
    if (!header || !table) return;

    const columnIndex = Array.from(
      header.parentElement?.children ?? [],
    ).indexOf(header);
    if (columnIndex < 0) return;

    const width = measureColumnContentWidth(table, columnIndex, column);
    setColumnWidths((current) => ({
      ...current,
      [column.key]: width,
    }));
  };

  const toggleColumnVisibility = (column: DataTableColumn<T>) => {
    if (!isColumnHideable(column)) return;

    setHiddenColumns((current) => {
      const hidden = current[column.key] === true;
      if (!hidden && visibleHideableColumnCount <= 1) return current;

      const next = { ...current };
      if (!hidden) {
        next[column.key] = true;
      } else if (defaultHiddenColumns.has(column.key)) {
        next[column.key] = false;
      } else {
        delete next[column.key];
      }

      return pruneHiddenColumns(next, columns, defaultHiddenColumns);
    });
  };

  const showAllColumns = () =>
    setHiddenColumns(
      pruneHiddenColumns(
        Object.fromEntries([...defaultHiddenColumns].map((key) => [key, false])),
        columns,
        defaultHiddenColumns,
      ),
    );

  const openHeaderColumnMenu = (
    event: ReactMouseEvent<HTMLTableCellElement>,
    column: DataTableColumn<T>,
  ) => {
    if (!showColumnVisibilityControl) return;
    event.preventDefault();
    setColumnMenu(menuStateFromPointer(event, column.key));
  };

  const openHeaderFilterMenu = (
    event: ReactMouseEvent<HTMLElement>,
    columnKey: string,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    setHeaderFilterMenu(menuStateFromTrigger(event, columnKey));
  };

  // A cell's server-filter actions and tag affordances, shared by the grid and
  // the list so a value keeps them in either layout.
  const decorateCell = (
    row: T,
    column: DataTableColumn<T>,
    rawValue: unknown,
    base: ReactNode,
  ): { content: ReactNode; hasCellFilterActions: boolean } => {
    let content = base;
    const serverFilterValue = resolveServerFilterValue(rawValue, row, column);
    const serverFilterDisplayValue = resolveCellFilterDisplayValue(
      rawValue,
      row,
      column,
    );
    const filterKey = column.filterKey;
    const hasCellFilterActions =
      !!filterKey && !!onCellFilterChange && serverFilterValue !== undefined;
    if (filterKey && onCellFilterChange && serverFilterValue !== undefined) {
      content = (
        <CellFilterActions
          value={serverFilterValue}
          {...(serverFilterDisplayValue !== undefined
            ? { displayValue: serverFilterDisplayValue }
            : {})}
          mode={cellFilters?.[filterKey]?.[serverFilterValue]}
          onChange={(mode) =>
            onCellFilterChange({ key: filterKey, value: serverFilterValue, mode })
          }
        >
          {content}
        </CellFilterActions>
      );
    }
    // Tag cells get the + / − filter affordance via context;
    // copy-to-clipboard works without it too.
    if (column.kind === "tags" && filterActionsByColumn[column.key]) {
      content = (
        <TagActionsProvider value={filterActionsByColumn[column.key]!}>
          {content}
        </TagActionsProvider>
      );
    }
    return { content, hasCellFilterActions };
  };

  // One real <a href> per row whose ::after overlay stretches across the whole
  // (relative) row: right/middle-click give native "open in new tab", plain
  // left-click routes client-side. The overlay paints over the cell, so a cell
  // with filter actions lifts them above it — otherwise the link swallows the
  // hover that reveals the include/exclude buttons.
  const linkRow = (href: string, content: ReactNode, liftContent: boolean) =>
    renderLink({
      to: href,
      // A stretched anchor over the whole row would otherwise start a native
      // link drag on pointerdown-and-move, which swallows the horizontal touch
      // pan a wide table needs.
      draggable: false,
      onDragStart: (event) => event.preventDefault(),
      className:
        "hover:underline after:absolute after:inset-0 after:content-[''] [-webkit-user-drag:none]",
      children: liftContent ? (
        <span className="relative z-10 inline-flex min-w-0 items-center">
          {content}
        </span>
      ) : (
        content
      ),
    });

  // A meta item is dropped when its renderer returns nothing, or — for a
  // column without one — when its value is empty, so the meta line never
  // carries a dangling separator.
  const listCell = (row: T, column: DataTableColumn<T>) => {
    const rawValue = resolveColumnValue(row, column);
    const render = column.listRender ?? column.render;
    const base = render ? render(rawValue, row) : formatCell(rawValue);
    const empty = render
      ? base == null || base === false || base === ""
      : rawValue == null || rawValue === "" || (Array.isArray(rawValue) && rawValue.length === 0);
    return { empty, ...decorateCell(row, column, rawValue, base) };
  };

  const renderListItem = (
    row: T,
    roles: NonNullable<typeof listRoles>,
    href: string | undefined,
  ) => {
    const title = listCell(row, roles.title);
    const status = roles.status ? listCell(row, roles.status).content : null;
    const meta = roles.meta.flatMap((column) => {
      const cell = listCell(row, column);
      if (cell.empty) return [];
      return [{ key: column.key, label: labelText(column), content: cell.content }];
    });
    return (
      <DataTableListItem
        title={href ? linkRow(href, title.content, title.hasCellFilterActions) : title.content}
        status={status}
        meta={meta}
      />
    );
  };

  return (
    <DensityValueProvider density={densityOverride ?? "comfortable"}>
      <div
        ref={layoutRef}
        className={cn("flex min-h-0 min-w-0 flex-1 flex-col gap-1", className)}
        data-density={densityOverride}
        data-layout={listMode ? "list" : renderCard ? "cards" : "table"}
      >
        {(showFilterBar || selectionToolbar || selectionBarNode) && (
          <FilterBar
            {...filterBarProps}
            {...(selectionBarNode ? { overlay: selectionBarNode } : {})}
            {...(externalSearch
              ? { search: externalSearch }
              : resolvedShowGlobalFilter
                ? {
                    search: {
                      value: effectiveGlobalFilter,
                      onChange: setEffectiveGlobalFilter,
                      placeholder: globalFilterPlaceholder,
                    },
                  }
                : {})}
            {...(barTimeRange ? { timeRange: barTimeRange } : {})}
            trailing={filterBarTrailing}
            filters={barFilters}
          />
        )}

        {toolbarPanel}

        {renderCard && !pageLocalSort && effectiveColumns.some((column) => column.sortable !== false) && (
          <div className="flex shrink-0 items-center gap-2 px-1 text-xs text-muted-foreground">
            <label className="flex items-center gap-1.5">
              Sort by
              <select
                aria-label="Sort cards by"
                className="h-7 rounded-md border border-input bg-background px-2 text-foreground"
                value={sort?.key ?? ""}
                onChange={(event) => {
                  const key = event.target.value;
                  if (!key) onSortChange?.(null);
                  else if (onSortChange) onSortChange({ key, dir: "asc" });
                  else toggle(key);
                }}
              >
                <option value="">Default order</option>
                {effectiveColumns.filter((column) => column.sortable !== false).map((column) => (
                  <option key={column.key} value={column.key}>{labelText(column)}</option>
                ))}
              </select>
            </label>
            {sort && (
              <button type="button" className="h-7 rounded-md border border-input px-2 text-foreground hover:bg-accent"
                onClick={() => {
                  if (onSortChange) onSortChange({ key: sort.key, dir: sort.dir === "asc" ? "desc" : "asc" });
                  else toggle(sort.key);
                }}
              >{sort.dir === "asc" ? "Ascending" : "Descending"}</button>
            )}
          </div>
        )}

        <div className="relative flex min-h-0 max-w-full flex-1 flex-col">
          {loading && error == null && (renderCard || listMode) ? (
            <LoadingBar
              data-testid="data-table-loading-bar"
              className="rounded-t-md"
            />
          ) : null}
          <div
            // The prop is spelled the React 19 way — RefObject<T | null>, which
            // is what useRef<T | null>(null) returns there — while the package
            // still type-checks against @types/react 18, where RefObject's
            // parameter is compared by variance rather than structurally. The
            // two shapes are the same object; the cast is what says so.
            ref={composeScrollRef}
            data-testid="data-table-scroll"
            className={cn(
              "min-h-0 max-w-full flex-1 overflow-auto overscroll-x-contain rounded-md border border-border bg-background",
              scrollContainerClassName,
            )}
            aria-busy={(loading && error == null) || undefined}
          >
            <table
              className={cn(
                renderCard || listMode ? "w-full text-left text-sm" : "w-max min-w-full text-left text-sm",
                // Cards and list items own one bounded column; tabular views pin widths after measurement.
                renderCard || listMode || Object.keys(pinnedColumnWidths).length > 0
                  ? "table-fixed"
                  : "table-auto",
              )}
            >
              {renderCard ? <colgroup><col /></colgroup> : listMode ? (
                <colgroup>
                  {rowSelection ? <col className="w-10" /> : null}
                  <col />
                </colgroup>
              ) : <colgroup>
                {rowSelection && error == null ? (
                  <col className="w-10" />
                ) : null}
                {visibleColumns.map((column) => (
                  <col
                    key={column.key}
                    // An error row spans every column and is the only body content
                    // there is, so the column widths have nothing left to size.
                    // Keeping them stretches the table far past the viewport and
                    // carries the error's own controls — copy, expand — out with
                    // it, reachable only by scrolling sideways.
                    style={
                      error == null
                        ? columnStyle(column, columnWidths, pinnedColumnWidths)
                        : undefined
                    }
                    // A 1px width makes the column ask for its content only,
                    // capped by the cell's max-width, and keeps it out of the
                    // leftover-width distribution that would otherwise widen a
                    // bounded column past its bound.
                    className={
                      (column.shrink || column.maxWidthChars !== undefined) &&
                      !column.grow &&
                      error == null
                        ? "w-px"
                        : undefined
                    }
                  />
                ))}
              </colgroup>}
              {renderCard ? (
                <thead className="sr-only"><tr><th scope="col">Results</th></tr></thead>
              ) : listMode ? (
                // A list has no column headers; with selection the head keeps
                // only the select-all box, everything else is for screen readers.
                <thead className={rowSelection && selectAllEnabled && error == null ? "border-b border-border bg-muted text-xs text-muted-foreground" : "sr-only"}>
                  <tr>
                    {rowSelection ? (
                      <th className={cn("w-10 text-center", DATA_TABLE_HEADER_DENSITY_CLASS)}>
                        {selectAllEnabled ? (
                          <input
                            ref={selectAllRef}
                            type="checkbox"
                            aria-label="Select all visible rows"
                            checked={allVisibleSelected}
                            disabled={!!selectedScope || selectableVisibleRows.length === 0}
                            onChange={toggleVisibleSelection}
                            className="size-3.5 rounded border-border accent-primary"
                          />
                        ) : null}
                      </th>
                    ) : null}
                    <th scope="col" className={cn("font-medium", DATA_TABLE_HEADER_DENSITY_CLASS)}>
                      {rowSelection && selectAllEnabled ? "Select all" : "Results"}
                    </th>
                  </tr>
                </thead>
              ) : (
              <thead className="sticky top-0 z-10 bg-table-header shadow-[0_1px_0_0_var(--tw-shadow-color)] shadow-border">
                <tr
                  ref={headRowRef}
                  className="border-b border-border text-xs text-muted-foreground"
                >
                  {rowSelection && error == null ? (
                    <th
                      className={cn(
                        "w-10 text-center",
                        DATA_TABLE_HEADER_DENSITY_CLASS,
                      )}
                    >
                      {selectAllEnabled ? (
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          aria-label="Select all visible rows"
                          checked={allVisibleSelected}
                          disabled={
                            !!selectedScope ||
                            selectableVisibleRows.length === 0
                          }
                          onChange={toggleVisibleSelection}
                          className="size-3.5 rounded border-border accent-primary"
                        />
                      ) : null}
                    </th>
                  ) : null}
                  {visibleColumns.map((column) => (
                    <th
                      key={column.key}
                      aria-sort={
                        column.sortable === false || pageLocalSort
                          ? undefined
                          : sort?.key !== column.key
                            ? "none"
                            : sort.dir === "asc"
                              ? "ascending"
                              : "descending"
                      }
                      className={cn(
                        "group/header relative whitespace-nowrap font-medium",
                        DATA_TABLE_HEADER_DENSITY_CLASS,
                        alignmentClass(column.align),
                        resizableColumns &&
                          column.resizable !== false &&
                          "select-none",
                        column.headerClassName,
                      )}
                      onContextMenu={(event) =>
                        openHeaderColumnMenu(event, column)
                      }
                    >
                      <div
                        className={cn(
                          "flex min-w-0 items-center gap-1",
                          headerAlignmentClass(column.align),
                          resizableColumns &&
                            column.resizable !== false &&
                            "pr-2",
                        )}
                      >
                        <span className="min-w-0">
                          {column.sortable === false || pageLocalSort ? (
                            <span
                              {...(pageLocalSort && column.sortable !== false
                                ? {
                                    title:
                                      "Sorting is served by the query while this table is paged by the server",
                                  }
                                : {})}
                            >
                              {column.label}
                            </span>
                          ) : (
                            <SortableHeader
                              active={sort?.key === column.key}
                              {...(sort?.key === column.key
                                ? { dir: sort.dir }
                                : {})}
                              {...(column.align ? { align: column.align } : {})}
                              onClick={() => toggle(column.key)}
                            >
                              {column.label}
                            </SortableHeader>
                          )}
                        </span>
                        {showHeaderFilterControls &&
                          (headerFilterByColumn.has(column.key) ||
                            columnTimeRange?.key === column.key) && (
                            <HeaderFilterButton
                              column={column}
                              active={
                                headerFilterByColumn.has(column.key)
                                  ? isFilterBarFilterActive(
                                      headerFilterByColumn.get(column.key)!,
                                    )
                                  : Boolean(
                                      columnTimeRange?.range.from ||
                                      columnTimeRange?.range.to,
                                    )
                              }
                              onOpen={(event) =>
                                openHeaderFilterMenu(event, column.key)
                              }
                            />
                          )}
                      </div>
                      {resizableColumns && column.resizable !== false && (
                        <span
                          role="separator"
                          aria-label={`Resize ${labelText(column)} column`}
                          aria-orientation="vertical"
                          className="absolute right-0 top-0 hidden h-full w-3 cursor-col-resize touch-none items-center justify-center border-r border-border/70 bg-gradient-to-l from-border/30 to-transparent transition-colors hover:border-primary hover:from-primary/20 md:flex"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                          }}
                          onDoubleClick={(event) =>
                            autoFitColumn(event, column)
                          }
                          onMouseDown={(event) =>
                            startColumnResize(event, column)
                          }
                        >
                          <span
                            aria-hidden
                            className="h-4 w-0.5 rounded-full bg-border transition-colors group-hover/header:bg-primary/70"
                          />
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
                {loading && error == null ? (
                  // In the sticky head, so it stays below the titles while rows scroll.
                  <tr role="presentation">
                    <td role="presentation" colSpan={tableColumnCount} className="relative h-0 p-0">
                      <LoadingBar data-testid="data-table-loading-bar" />
                    </td>
                  </tr>
                ) : null}
              </thead>
              )}
              <tbody ref={virtual.setTbodyEl}>
                {error != null ? (
                  <DataTableErrorRow
                    colSpan={tableColumnCount}
                    error={error}
                  />
                ) : placeholders ? (
                  <DataTableLoadingRows
                    columns={listMode ? visibleColumns.slice(0, 1) : visibleColumns}
                    rowCount={loadingRowCount}
                    message={loadingMessage}
                    selection={!!rowSelection}
                  />
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={tableColumnCount}
                      className="px-4 py-10 text-center text-sm text-muted-foreground"
                    >
                      {emptyMessage}
                    </td>
                  </tr>
                ) : (
                  <>
                  {/* Spacers stand in for the rows outside the window so the
                      scrollbar reflects the whole list. The height goes on the
                      <td>: a <tr>'s height is only a minimum in CSS table
                      layout, and browsers disagree about it. colSpan keeps them
                      out of column sizing. */}
                  {virtual.enabled && virtual.spacers.top > 0 && (
                    <tr aria-hidden data-virtual-spacer="top">
                      <td
                        colSpan={tableColumnCount}
                        style={{
                          height: virtual.spacers.top,
                          padding: 0,
                          border: 0,
                        }}
                      />
                    </tr>
                  )}
                  {renderedStream.map(({ item, index }) => {
                    // Only a virtualized table measures and indexes its rows;
                    // otherwise these stay undefined and the markup is unchanged.
                    const rowHooks = virtual.enabled
                      ? {
                          ref: virtual.virtualizer.measureElement,
                          "data-index": index,
                        }
                      : {};
                    if (item.kind === "expansion") {
                      return (
                        <tr
                          key={`expand:${item.record.id}`}
                          {...rowHooks}
                        >
                          <td
                            colSpan={tableColumnCount}
                            className="bg-muted/40 p-density-3"
                          >
                            <div
                              data-testid="data-table-expansion"
                              className="sticky left-density-3 w-[calc(var(--dt-viewport-w)-2*var(--spacing-density-3))] overflow-x-auto rounded-md border border-border bg-background p-density-3"
                            >
                              {item.content}
                            </div>
                          </td>
                        </tr>
                      );
                    }
                    if (item.kind === "group") {
                      return (
                        <DataTableGroupHeaderRow
                          key={`group:${item.group.key}`}
                          {...(virtual.enabled
                            ? {
                                rowRef: virtual.virtualizer.measureElement,
                                dataIndex: index,
                              }
                            : {})}
                          label={item.group.label}
                          meta={item.group.meta}
                          metaAlign={effectiveGrouping?.metaAlign ?? "end"}
                          {...(effectiveGrouping?.metaClassName
                            ? { metaClassName: effectiveGrouping.metaClassName }
                            : {})}
                          count={item.group.records.length}
                          colSpan={tableColumnCount}
                          collapsed={item.group.collapsed}
                          onToggleCollapsed={() =>
                            setCollapseStateByMode((current) => ({
                              ...current,
                              [collapseStateKey]: {
                                ...current[collapseStateKey],
                                groups: {
                                  ...current[collapseStateKey]?.groups,
                                  [item.group.key]: !item.group.collapsed,
                                },
                              },
                            }))
                          }
                          {...(rowSelection && selectAllEnabled
                            ? {
                                selection: {
                                  selectableCount: item.group.records.filter(
                                    (record) =>
                                      rowSelection.isRowSelectable?.(
                                        record.row,
                                      ) ?? true,
                                  ).length,
                                  selectedCount: selectedScope
                                    ? item.group.records.filter(
                                        (record) =>
                                          rowSelection.isRowSelectable?.(
                                            record.row,
                                          ) ?? true,
                                      ).length
                                    : item.group.records.filter(
                                        (record) =>
                                          (rowSelection.isRowSelectable?.(
                                            record.row,
                                          ) ??
                                            true) &&
                                          selectedRowIDs.has(record.id),
                                      ).length,
                                  disabled: !!selectedScope,
                                  onToggle: () =>
                                    toggleGroupSelection(item.group.records),
                                },
                              }
                            : {})}
                        />
                      );
                    }
                    const record = item.record;
                    if (renderCard) {
                      // A card holds its own link and controls, so the row is a
                      // pointer target only: keyboard and new-tab opening go
                      // through the card's own link, and a click on a control
                      // inside the card stays that control's.
                      const cardHref = getRowHref?.(record.row);
                      const cardClickable = !!cardHref || !!onRowClick;
                      return (
                        <tr
                          key={record.id}
                          {...rowHooks}
                          className={cn("align-top", cardClickable && "cursor-pointer hover:bg-accent/40")}
                          onClick={cardClickable ? (event) => {
                            if ((event.target as Element).closest(CARD_CONTROLS) || window.getSelection()?.toString()) return;
                            if (cardHref) navigate(cardHref);
                            else onRowClick?.(record.row);
                          } : undefined}
                        >
                          <td className="border-b border-border/60 p-density-2">{renderCard(record.row)}</td>
                        </tr>
                      );
                    }
                    const href = getRowHref?.(record.row);
                    const expanded = expandedRowIds
                      ? expandedRowIds.includes(record.id)
                      : (localExpandedRows[record.id] ?? false);
                    const expandedContent =
                      renderExpandedRow?.(record.row, {
                        columns: effectiveColumns,
                        visibleColumns,
                        filterActionsByColumn,
                      }) ?? null;
                    const expandable = expandedContent !== null;
                    const expandsInline = expandable && detailStyle === "row";
                    const opensDialog = expandable && detailStyle === "dialog";
                    const rowClickEnabled =
                      isRowClickable?.(record.row) ?? !!onRowClick;
                    const rowSelectable =
                      rowSelection?.isRowSelectable?.(record.row) ?? true;
                    const selectionClickEnabled =
                      !!rowSelection?.toggleOnRowClick &&
                      rowSelectable &&
                      !selectedScope;
                    const clickable =
                      !!href ||
                      rowClickEnabled ||
                      expandable ||
                      selectionClickEnabled;
                    const activateRow = () => {
                      if (selectionClickEnabled) toggleRowSelection(record);
                      if (expandsInline) {
                        if (expandedRowIds) {
                          onExpandedRowIdsChange?.(
                            expanded
                              ? expandedRowIds.filter((id) => id !== record.id)
                              : [...expandedRowIds, record.id],
                          );
                        } else {
                          setLocalExpandedRows((current) => ({
                            ...current,
                            [record.id]: !current[record.id],
                          }));
                        }
                      }
                      if (opensDialog) setDetailRow(record);
                      if (rowClickEnabled) onRowClick?.(record.row);
                    };

                    return (
                      <Fragment key={record.id}>
                        <tr
                          {...rowHooks}
                          // The expansion is now a sibling row rather than a
                          // child, so the relationship has to be stated.
                          aria-expanded={expandsInline ? expanded : undefined}
                          aria-selected={
                            selectedRowId === undefined
                              ? undefined
                              : record.id === selectedRowId
                          }
                          className={cn(
                            "relative border-b border-border/60 align-top",
                            clickable && "cursor-pointer hover:bg-accent/40",
                            clickable &&
                              !href &&
                              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                            ((selectedScope && rowSelectable) ||
                              selectedRowIDs.has(record.id) ||
                              (selectedRowId != null &&
                                record.id === selectedRowId)) &&
                              "bg-accent/50",
                            getRowClassName?.(record.row),
                          )}
                          tabIndex={clickable && !href ? 0 : undefined}
                          onClick={activateRow}
                          onKeyDown={(event) => {
                            if (href || event.target !== event.currentTarget)
                              return;
                            if (event.key !== "Enter" && event.key !== " ")
                              return;
                            event.preventDefault();
                            activateRow();
                          }}
                        >
                          {rowSelection ? (
                            <td
                              className={cn(
                                // relative z-10 keeps the checkbox above the row's
                                // stretched-link overlay so it stays clickable.
                                "relative z-10 w-10 text-center",
                                DATA_TABLE_CELL_DENSITY_CLASS,
                              )}
                              onClick={(event) => event.stopPropagation()}
                            >
                              <input
                                type="checkbox"
                                aria-label={`Select row ${record.id}`}
                                checked={
                                  (!!selectedScope && rowSelectable) ||
                                  selectedRowIDs.has(record.id)
                                }
                                disabled={!!selectedScope || !rowSelectable}
                                onChange={() => toggleRowSelection(record)}
                                className="size-3.5 rounded border-border accent-primary"
                              />
                            </td>
                          ) : null}
                          {listRoles ? (
                            <td className="min-w-0 border-0 px-density-3 py-density-2">
                              {renderListItem(record.row, listRoles, href)}
                            </td>
                          ) : visibleColumns.map((column) => {
                            const rawValue = resolveColumnValue(
                              record.row,
                              column,
                            );
                            const { content, hasCellFilterActions } =
                              decorateCell(
                                record.row,
                                column,
                                rawValue,
                                column.render
                                  ? column.render(rawValue, record.row)
                                  : formatCell(rawValue),
                              );

                            return (
                              <td
                                key={column.key}
                                className={cn(
                                  DATA_TABLE_CELL_DENSITY_CLASS,
                                  alignmentClass(column.align),
                                  column.cellClassName,
                                )}
                                style={cellSizingStyle(
                                  column,
                                  columnWidths[column.key],
                                )}
                              >
                                <CellContent column={column}>
                                  {href && column.key === linkColumnKey
                                    ? linkRow(href, content, hasCellFilterActions)
                                    : content}
                                </CellContent>
                              </td>
                            );
                          })}
                        </tr>
                        {/* The inline expansion is its own stream item (see
                            rowStream) rather than a sibling here, so the
                            virtualizer can measure it as one row. */}
                      </Fragment>
                    );
                  })}
                  {virtual.enabled && virtual.spacers.bottom > 0 && (
                    <tr aria-hidden data-virtual-spacer="bottom">
                      <td
                        colSpan={tableColumnCount}
                        style={{
                          height: virtual.spacers.bottom,
                          padding: 0,
                          border: 0,
                        }}
                      />
                    </tr>
                  )}
                  </>
                )}
                {error == null && sentinelActive && (
                  <tr ref={infiniteSentinelRef} aria-hidden>
                    <td
                      colSpan={tableColumnCount}
                      className="p-density-2 text-center text-xs text-muted-foreground"
                    >
                      {sentinelLabel}
                    </td>
                  </tr>
                )}
              </tbody>
              {summaryRow && error == null && !renderCard && !listMode && sorted.length > 0 && (
                <DataTableSummaryFooter
                  summaryRow={summaryRow}
                  columns={visibleColumns}
                  rows={sorted.map((record) => record.row)}
                  selection={!!rowSelection}
                  columnWidths={columnWidths}
                />
              )}
            </table>
          </div>
          {!renderCard && !listMode && <DataTableOverflowCue scroll={scrollElement} />}
        </div>

        {renderedFooter !== null && (
          <div className="shrink-0 px-1 text-xs text-muted-foreground">
            {renderedFooter}
          </div>
        )}

        {error == null && pagination ? (
          <DataTablePaginationFooter
            pagination={pagination}
            visibleRowCount={pagination.counted?.onPage ?? sorted.length}
            infinite={!!infinite}
          />
        ) : null}
        {detailStyle === "dialog" && renderExpandedRow && (
          <Modal
            open={detailRow !== null}
            onClose={() => setDetailRow(null)}
            size={detailDialogSize}
            {...(detailRow
              ? {
                  footer: detailDialogFooter?.(detailRow.row),
                  title:
                    typeof detailDialogTitle === "function"
                      ? detailDialogTitle(detailRow.row)
                      : detailDialogTitle,
                }
              : {})}
          >
            {detailRow
              ? renderExpandedRow(detailRow.row, {
                  columns: effectiveColumns,
                  visibleColumns,
                  filterActionsByColumn,
                })
              : null}
          </Modal>
        )}
        {columnMenu && showTablePreferencesControl && preferencesSheet && (
          <DataTablePreferencesSheet
            open
            columns={effectiveColumns}
            hiddenColumns={hiddenColumns}
            activeColumnKey={columnMenu.columnKey}
            actions={preferencesMenuActions}
            showColumnVisibilityControl={showColumnVisibilityControl}
            showDensityControl={resolvedShowDensityControl}
            showThemeControl={showThemeControl}
            themeMenuValue={themeMenuValue}
            densityOverride={densityOverride}
            visibleHideableColumnCount={visibleHideableColumnCount}
            onToggle={toggleColumnVisibility}
            onShowAll={showAllColumns}
            onDensityChange={setDensityOverride}
            {...(onThemeChange ? { onThemeChange } : {})}
            onClose={() => setColumnMenu(null)}
          />
        )}
        {columnMenu && showTablePreferencesControl && !preferencesSheet && (
          <ColumnVisibilityMenu
            columns={effectiveColumns}
            hiddenColumns={hiddenColumns}
            anchor={columnMenu}
            actions={preferencesMenuActions}
            showColumnVisibilityControl={showColumnVisibilityControl}
            showDensityControl={resolvedShowDensityControl}
            showThemeControl={showThemeControl}
            themeMenuValue={themeMenuValue}
            densityOverride={densityOverride}
            visibleHideableColumnCount={visibleHideableColumnCount}
            onToggle={toggleColumnVisibility}
            onShowAll={showAllColumns}
            onDensityChange={setDensityOverride}
            {...(onThemeChange ? { onThemeChange } : {})}
            onClose={() => setColumnMenu(null)}
          />
        )}
        {headerFilterMenu && (
          <HeaderFilterMenu
            filter={headerFilterByColumn.get(headerFilterMenu.columnKey ?? "")}
            {...(columnTimeRange &&
            columnTimeRange.key === headerFilterMenu.columnKey
              ? { timeRange: columnTimeRange.range }
              : {})}
            anchor={headerFilterMenu}
            onClose={() => setHeaderFilterMenu(null)}
          />
        )}
      </div>
    </DensityValueProvider>
  );
}

function resolveServerFilterValue<T extends Record<string, unknown>>(
  rawValue: unknown,
  row: T,
  column: DataTableColumn<T>,
): string | undefined {
  const value = column.serverFilterValue
    ? column.serverFilterValue(rawValue, row)
    : rawValue;
  switch (typeof value) {
    case "string":
      return value || undefined;
    case "number":
    case "boolean":
      return String(value);
    default:
      return undefined;
  }
}

function resolveCellFilterDisplayValue<T extends Record<string, unknown>>(
  rawValue: unknown,
  row: T,
  column: DataTableColumn<T>,
): string | undefined {
  const value = column.serverFilterLabel
    ? column.serverFilterLabel(rawValue, row)
    : rawValue;
  switch (typeof value) {
    case "string":
      return value || undefined;
    case "number":
    case "boolean":
      return String(value);
    default:
      return undefined;
  }
}

const DEFAULT_PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100, 200];

// useCursorTrail remembers the cursors used to reach each page, which is what
// makes a cursor walk steppable backwards at all: a cursor points forward only,
// so "the previous page" is a position the client already visited rather than
// one it can ask the server to compute.
//
// The position is derived from the cursor the caller is currently on rather
// than tracked alongside it, so a filter change — which clears the cursor and
// invalidates every token minted under the old query — lands back on the first
// page with no stale entry left for Previous to walk into. The trail behind it
// is discarded by the next push, which slices at the derived index.
//
// A cursor the trail has never seen (one restored from a URL, say) is a page
// the client cannot number: it counts as one page in, and Previous returns to
// the start rather than guessing at a position it was not there for.
function useCursorTrail(cursor: DataTableCursorPagination | undefined) {
  const [trail, setTrail] = useState<string[]>([]);
  const current = cursor?.current;
  const index = current == null ? 0 : Math.max(trail.indexOf(current) + 1, 1);

  return {
    page: index,
    push: (next: string) =>
      setTrail((previous) => [...previous.slice(0, index), next]),
    previous: () => (index <= 1 ? undefined : trail[index - 2]),
  };
}

/**
 * Says what a selection actually covers once it can outgrow the page, and
 * offers the one step the header checkbox cannot take. Once the selection
 * spans the matched set it stops offering and starts reporting, because the
 * only thing left to do with it is let it go.
 */
function SelectionScopeNotice({
  noun,
  loading,
  total,
  selectedCount,
  nextScope,
  onClear,
}: {
  noun: string;
  loading?: boolean;
  /** The widest scope, which is what the count is measured against. */
  total: number;
  selectedCount: number;
  /** The narrowest scope the selection has not covered, if any is left. */
  nextScope?: DataTableSelectAllScope & { total: number };
  onClear: () => void;
}) {
  return (
    <div
      role="status"
      data-testid="data-table-selection-scope"
      className="flex flex-wrap items-center gap-density-2 text-xs text-muted-foreground"
    >
      <span>
        {selectedCount >= total
          ? `All ${total.toLocaleString()} ${noun} selected.`
          : `${selectedCount.toLocaleString()} of ${total.toLocaleString()} ${noun} selected.`}
      </span>
      {nextScope ? (
        <button
          type="button"
          className="rounded-md border border-border bg-background px-2 py-0.5 font-medium text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
          disabled={loading}
          onClick={nextScope.onSelectAll}
        >
          {loading
            ? "Selecting…"
            : (nextScope.label ??
              `Select all ${nextScope.total.toLocaleString()} ${noun}`)}
        </button>
      ) : null}
      <button
        type="button"
        className="rounded-md border border-border bg-background px-2 py-0.5 font-medium text-foreground hover:bg-accent"
        onClick={onClear}
      >
        Clear selection
      </button>
    </div>
  );
}

// DataTablePaginationFooter renders a small page-size selector and prev/next
// controls below the table. Pure presentation: every interaction routes
// straight to the caller-supplied callbacks so the data layer (which lives in
// CommandOutput / OperationCommandPage) stays the source of truth for which
// rows are visible.
function DataTablePaginationFooter({
  pagination,
  visibleRowCount,
  infinite = false,
}: {
  pagination: DataTablePagination;
  visibleRowCount: number;
  /** Infinite scroll owns the paging; see `steppable` and `rangeStart` below. */
  infinite?: boolean;
}) {
  const {
    page,
    pageSize,
    total,
    totalRelation,
    cursor,
    onPageChange,
    onPageSizeChange,
  } = pagination;
  const options = Array.from(
    new Set([
      ...(pagination.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS),
      pageSize,
    ]),
  ).sort((a, b) => a - b);
  const trail = useCursorTrail(cursor);
  const safePage = cursor ? trail.page : Math.max(0, page);
  const approximate = totalRelation === "gte";
  // A page count derived from a lower bound is a lower bound too, and offering
  // it as "of N" invites a jump to a page that may not exist. A cursor walk has
  // no page numbers to jump between at all.
  const totalPages =
    total != null && pageSize > 0 && !approximate && !cursor
      ? Math.max(1, Math.ceil(total / pageSize))
      : undefined;
  const atFirst = safePage === 0;
  const atLast = cursor
    ? cursor.next == null
    : pagination.hasMore != null
      ? !pagination.hasMore
      : totalPages != null
        ? safePage >= totalPages - 1
        : visibleRowCount < pageSize;
  const hasVisibleRows = visibleRowCount > 0;
  // Under infinite scroll every page fetched so far is stacked on screen, so the
  // run starts at the first row rather than at the offset the most recent
  // request happened to use — quoting that offset would report a window the
  // reader is not looking at.
  const rangeStart =
    total === 0 || !hasVisibleRows ? 0 : infinite ? 1 : safePage * pageSize + 1;
  const rangeEnd =
    total != null && hasVisibleRows
      ? Math.min(
          approximate ? Infinity : total,
          rangeStart + Math.max(visibleRowCount - 1, 0),
        )
      : visibleRowCount;
  const rangeLabel =
    total != null
      ? `${rangeStart}-${rangeEnd} of ${approximate ? `~${total}+` : total}${pagination.counted ? ` ${pagination.counted.noun}` : ""}`
      : `${visibleRowCount} ${pagination.counted?.noun ?? (visibleRowCount === 1 ? "row" : "rows")}`;

  // A surface with neither a page callback nor a cursor has no second page to
  // offer. It still reports what it is showing and still resizes — a count is a
  // fact about the result, not a paging control. Infinite scroll lands in the
  // same place from the other direction: the pages are all still on screen, and
  // a position nobody can step back to is not worth a button.
  const steppable = !infinite && (cursor != null || onPageChange != null);

  const goPrevious = () => {
    if (!cursor) {
      onPageChange?.(Math.max(0, safePage - 1));
      return;
    }
    cursor.onCursorChange(trail.previous());
  };
  const goNext = () => {
    if (!cursor) {
      onPageChange?.(safePage + 1);
      return;
    }
    if (cursor.next == null) return;
    trail.push(cursor.next);
    cursor.onCursorChange(cursor.next);
  };

  const compact = useMediaQuery(belowBreakpoint("sm"));

  return (
    <div className="flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border/70 px-1 pt-2 text-xs text-muted-foreground max-sm:flex-nowrap sm:gap-3">
      <div aria-live="polite" className="min-w-0 truncate whitespace-nowrap">
        {rangeLabel}
      </div>
      <div className="flex items-center gap-2 max-sm:flex-nowrap sm:flex-wrap sm:gap-3">
        <label className="flex items-center gap-1.5">
          <span className="max-sm:sr-only">Rows per page</span>
          <select
            className="h-9 rounded-md border border-border bg-background px-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-7"
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
          >
            {options.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        {steppable ? (
          <>
            <span
              className={cn("text-center", !compact && "min-w-20")}
              title={`Page ${safePage + 1}${totalPages != null ? ` of ${totalPages}` : ""}`}
            >
              {compact
                ? `${safePage + 1}${totalPages != null ? `/${totalPages}` : ""}`
                : `Page ${safePage + 1}${totalPages != null ? ` of ${totalPages}` : ""}`}
            </span>
            <button
              type="button"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 sm:h-7 sm:w-7"
              aria-label="Previous page"
              title="Previous page"
              disabled={atFirst}
              onClick={goPrevious}
            >
              <Icon icon={UiArrowLeft} />
            </button>
            <button
              type="button"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 sm:h-7 sm:w-7"
              aria-label="Next page"
              title="Next page"
              disabled={atLast}
              onClick={goNext}
            >
              <Icon icon={UiArrowRight} />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

function DataTableGroupHeaderRow({
  label,
  meta,
  metaAlign,
  metaClassName,
  count,
  colSpan,
  collapsed,
  onToggleCollapsed,
  selection,
  rowRef,
  dataIndex,
}: {
  label: ReactNode;
  meta: ReactNode;
  metaAlign: DataTableGroupMetaAlign;
  metaClassName?: string;
  count: number;
  colSpan: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  selection?: {
    selectableCount: number;
    selectedCount: number;
    disabled?: boolean;
    onToggle: () => void;
  };
  // Set only when the table is virtualized: a group header is one measured item
  // in the same index space as the data rows, so it carries the same hooks.
  rowRef?: (node: HTMLTableRowElement | null) => void;
  dataIndex?: number;
}) {
  const allSelected =
    !!selection &&
    selection.selectableCount > 0 &&
    selection.selectedCount === selection.selectableCount;
  const someSelected =
    !!selection && selection.selectedCount > 0 && !allSelected;
  const checkboxRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (checkboxRef.current) checkboxRef.current.indeterminate = someSelected;
  }, [someSelected]);

  return (
    <tr
      ref={rowRef}
      data-index={dataIndex}
      className="border-b border-border/60 bg-muted/40"
    >
      <td colSpan={colSpan} className="px-density-2 py-density-1">
        <div className="flex items-center gap-2">
          {selection ? (
            <input
              ref={checkboxRef}
              type="checkbox"
              aria-label={`Select group ${typeof label === "string" ? label : count}`}
              checked={allSelected}
              disabled={selection.disabled || selection.selectableCount === 0}
              onChange={selection.onToggle}
              className="size-3.5 rounded border-border accent-primary"
            />
          ) : null}
          <button
            type="button"
            aria-expanded={!collapsed}
            onClick={onToggleCollapsed}
            className={cn(
              "flex min-w-0 items-center gap-1.5 text-left text-sm font-semibold text-foreground hover:text-primary",
              // `flex-1` is what pushes the meta to the trailing edge. Dropping
              // it lets the meta sit right after the count instead.
              metaAlign === "end" && "flex-1",
            )}
          >
            <Icon
              icon={collapsed ? UiChevronRight : UiChevronDown}
              className="shrink-0 text-muted-foreground"
            />
            <span className="truncate">{label}</span>
            <span className="shrink-0 font-normal text-muted-foreground">
              {count}
            </span>
          </button>
          {meta ? (
            <div
              className={cn(
                "shrink-0 text-sm text-muted-foreground",
                metaClassName,
              )}
            >
              {meta}
            </div>
          ) : null}
        </div>
      </td>
    </tr>
  );
}

function DataTableLoadingRows<T extends Record<string, unknown>>({
  columns,
  rowCount,
  message,
  selection,
}: {
  columns: DataTableColumn<T>[];
  rowCount: number;
  message: ReactNode;
  selection: boolean;
}) {
  const safeRowCount = Math.max(1, rowCount);
  const safeColumnCount = Math.max(1, columns.length + (selection ? 1 : 0));

  return (
    <>
      <tr className="border-b border-border/60 bg-muted/20">
        <td
          colSpan={safeColumnCount}
          className={cn(DATA_TABLE_CELL_DENSITY_CLASS, "p-0")}
        >
          <div className="h-0.5 w-full overflow-hidden bg-muted">
            <div className="h-full w-1/2 animate-pulse rounded-full bg-primary/70" />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
            <span
              aria-hidden
              className="h-3 w-3 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
            />
            <span>{message}</span>
          </div>
        </td>
      </tr>
      {Array.from({ length: safeRowCount }).map((_, rowIndex) => (
        <tr key={rowIndex} className="border-b border-border/60">
          {selection ? (
            <td className={cn("w-10", DATA_TABLE_CELL_DENSITY_CLASS)}>
              <span className="mx-auto block size-3.5 animate-pulse rounded bg-muted" />
            </td>
          ) : null}
          {columns.map((column, columnIndex) => (
            <td
              key={column.key}
              className={cn(
                DATA_TABLE_CELL_DENSITY_CLASS,
                alignmentClass(column.align),
                column.cellClassName,
              )}
              style={cellSizingStyle(column, undefined)}
            >
              <CellContent column={column}>
                <span
                  aria-hidden
                  className={cn(
                    "block h-3 animate-pulse rounded-full bg-muted",
                    loadingSkeletonWidth(columnIndex),
                  )}
                />
              </CellContent>
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

function DataTableErrorRow({
  colSpan,
  error,
}: {
  colSpan: number;
  error: ReactNode;
}) {
  return (
    <tr className="border-b border-border/60">
      <td
        colSpan={Math.max(1, colSpan)}
        className={cn(DATA_TABLE_CELL_DENSITY_CLASS, "p-density-3")}
      >
        {/*
          w-0 min-w-full keeps the error out of the table's width calculation:
          a cell sizes to its content, so an error carrying a long unbroken
          line — a response body, a SQL statement — would widen the table
          itself and push its own copy and expand controls off-screen.
        */}
        <div role="alert" className="w-0 min-w-full overflow-hidden">
          {error}
        </div>
      </td>
    </tr>
  );
}

function HeaderFilterButton<T extends Record<string, unknown>>({
  column,
  active,
  onOpen,
}: {
  column: DataTableColumn<T>;
  active: boolean;
  onOpen: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Open ${labelText(column)} column filter`}
      aria-haspopup="dialog"
      aria-pressed={active}
      className={cn(
        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "bg-accent text-foreground",
      )}
      onClick={onOpen}
    >
      <span
        data-filter-icon-state={active ? "filled" : "outline"}
        className="inline-flex"
      >
        <Icon icon={active ? UiFilterFilled : UiFilter} className="text-xs" />
      </span>
    </button>
  );
}

function HeaderFilterMenu({
  filter,
  timeRange,
  anchor,
  onClose,
}: {
  filter: FilterBarFilter | undefined;
  timeRange?: FilterBarRangeProps;
  anchor: ColumnMenuState;
  onClose: () => void;
}) {
  const position = useMenuPanelPosition(anchor);
  if (!filter && !timeRange) return null;

  const label = filter?.label ?? "Time range";
  const timeRangeActive = Boolean(timeRange?.from || timeRange?.to);

  return (
    <div
      ref={position.ref}
      role="dialog"
      aria-label={`${label} column filter`}
      className="z-50 max-w-[calc(100vw-1rem)] overflow-auto rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-lg shadow-black/5"
      style={position.style}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="truncate text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <div className="flex items-center gap-1">
          {filter && (
            <button
              type="button"
              className="rounded px-1.5 py-0.5 text-xs text-primary transition-colors hover:bg-accent focus:bg-accent focus:outline-none disabled:text-muted-foreground"
              onClick={() => clearFilterBarFilter(filter)}
              disabled={!isFilterBarFilterActive(filter)}
            >
              Clear all
            </button>
          )}
          {timeRange && (
            <button
              type="button"
              className="rounded px-1.5 py-0.5 text-xs text-primary transition-colors hover:bg-accent focus:bg-accent focus:outline-none disabled:text-muted-foreground"
              onClick={() => timeRange.onApply("", "")}
              disabled={!timeRangeActive}
            >
              Clear all
            </button>
          )}
          <button
            type="button"
            aria-label="Close column filter"
            title="Close"
            className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:outline-none"
            onClick={onClose}
          >
            <Icon icon={UiClose} className="text-sm" />
          </button>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {filter && <FilterBarFilterPanel filter={filter} chrome="embedded" />}
        {timeRange && (
          <FilterBarRangePanel kind="time" label="Time range" {...timeRange} />
        )}
      </div>
    </div>
  );
}

function ColumnVisibilityTrigger({
  opensSheet,
  onOpen,
}: {
  opensSheet: boolean;
  onOpen: (event: ReactMouseEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      aria-label="Open column menu"
      aria-haspopup={opensSheet ? "dialog" : "menu"}
      className="inline-flex h-8 w-8 max-sm:h-9 max-sm:w-9 items-center justify-center rounded-md border border-input bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      onClick={(event) => {
        event.stopPropagation();
        onOpen(event);
      }}
    >
      <Icon icon={UiEllipsis} className="text-sm" />
    </button>
  );
}

function ColumnVisibilityMenu<T extends Record<string, unknown>>({
  columns,
  hiddenColumns,
  anchor,
  actions,
  showColumnVisibilityControl,
  showDensityControl,
  showThemeControl,
  themeMenuValue,
  densityOverride,
  visibleHideableColumnCount,
  onToggle,
  onShowAll,
  onDensityChange,
  onThemeChange,
  onClose,
}: {
  columns: DataTableColumn<T>[];
  hiddenColumns: Record<string, boolean>;
  anchor: ColumnMenuState;
  actions: DataTableMenuAction[];
  showColumnVisibilityControl: boolean;
  showDensityControl: boolean;
  showThemeControl: boolean;
  themeMenuValue: Theme | undefined;
  densityOverride: Density | undefined;
  visibleHideableColumnCount: number;
  onToggle: (column: DataTableColumn<T>) => void;
  onShowAll: () => void;
  onDensityChange: (density: Density | undefined) => void;
  onThemeChange?: (theme: Theme) => void;
  onClose: () => void;
}) {
  const activeColumn = anchor.columnKey
    ? columns.find((column) => column.key === anchor.columnKey)
    : undefined;
  const canHideActiveColumn =
    activeColumn &&
    isColumnHideable(activeColumn) &&
    visibleHideableColumnCount > 1;
  const hasActions = actions.length > 0;
  const position = useMenuPanelPosition(anchor);

  return (
    <div
      ref={position.ref}
      role="menu"
      aria-label="Column menu"
      className="z-50 min-w-[16rem] max-w-[calc(100vw-1rem)] overflow-auto rounded-md border border-border bg-popover p-1.5 text-popover-foreground shadow-lg shadow-black/5"
      style={position.style}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {showColumnVisibilityControl && (
        <>
          <div className="flex items-center justify-between gap-3 px-2 py-1.5 text-xs font-medium text-muted-foreground">
            <span>Columns</span>
            <button
              type="button"
              className="rounded px-1.5 py-0.5 text-xs text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:outline-none"
              onClick={onShowAll}
            >
              Show all
            </button>
          </div>

          {activeColumn && (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={!canHideActiveColumn}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:outline-none",
                  !canHideActiveColumn && "cursor-not-allowed opacity-50",
                )}
                onClick={() => {
                  if (!canHideActiveColumn) return;
                  onToggle(activeColumn);
                  onClose();
                }}
              >
                <Icon
                  icon={UiEyeClosed}
                  className="text-sm text-muted-foreground"
                />
                <span>Hide {labelText(activeColumn)}</span>
              </button>
              <div className="my-1 h-px bg-border" />
            </>
          )}

          <div className="max-h-72 overflow-auto">
            {columns.map((column) => {
              const hideable = isColumnHideable(column);
              const visible = hiddenColumns[column.key] !== true;
              const disabled =
                !hideable || (visible && visibleHideableColumnCount <= 1);
              return (
                <label
                  key={column.key}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent hover:text-accent-foreground",
                    disabled && "cursor-not-allowed opacity-50",
                  )}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-border"
                    checked={visible}
                    disabled={disabled}
                    onChange={() => onToggle(column)}
                  />
                  <span className="truncate">{labelText(column)}</span>
                </label>
              );
            })}
          </div>
        </>
      )}

      {showDensityControl && (
        <DensityMenuSection
          densityOverride={densityOverride}
          separated={showColumnVisibilityControl}
          onDensityChange={onDensityChange}
        />
      )}

      {hasActions && (
        <MenuActionSection
          actions={actions}
          separated={showColumnVisibilityControl || showDensityControl}
          onClose={onClose}
        />
      )}

      {showThemeControl && onThemeChange && (
        <ThemeMenuSection
          value={themeMenuValue ?? "system"}
          separated={
            showColumnVisibilityControl || showDensityControl || hasActions
          }
          onChange={onThemeChange}
        />
      )}
    </div>
  );
}

function DataTableSummaryFooter<T extends Record<string, unknown>>({
  summaryRow,
  columns,
  rows,
  selection,
  columnWidths,
}: {
  summaryRow: DataTableSummaryRow<T>;
  columns: DataTableColumn<T>[];
  rows: T[];
  selection: boolean;
  columnWidths: Record<string, number>;
}) {
  return (
    <tfoot
      data-testid="data-table-summary-row"
      className="sticky bottom-0 z-10 border-t border-border bg-muted font-medium shadow-[0_-1px_0_0_var(--tw-shadow-color)] shadow-border"
    >
      <tr>
        {selection ? <td className={DATA_TABLE_CELL_DENSITY_CLASS} /> : null}
        {columns.map((column, index) => {
          const cell =
            column.key in summaryRow.cells
              ? summaryRow.cells[column.key]
              : index === 0
                ? summaryRow.label
                : undefined;
          return (
            <td
              key={column.key}
              className={cn(
                DATA_TABLE_CELL_DENSITY_CLASS,
                alignmentClass(column.align),
                column.cellClassName,
              )}
              style={cellSizingStyle(column, columnWidths[column.key])}
            >
              <CellContent column={column}>
                {typeof cell === "function" ? cell({ rows, column }) : cell}
              </CellContent>
            </td>
          );
        })}
      </tr>
    </tfoot>
  );
}

function CellContent<T extends Record<string, unknown>>({
  column,
  children,
}: {
  column: DataTableColumn<T>;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(cellContentClassName(column), alignmentClass(column.align))}
    >
      {children}
    </div>
  );
}

function getSortValue<T extends Record<string, unknown>>(
  row: T,
  column: DataTableColumn<T>,
) {
  const rawValue = resolveColumnValue(row, column);
  return column.sortValue ? column.sortValue(rawValue, row) : rawValue;
}

function getFilterNumbers<T extends Record<string, unknown>>(
  row: T,
  column: DataTableColumn<T>,
) {
  return normalizeNumbers(getFilterCandidate(row, column));
}

function normalizeNumbers(value: FilterValue | unknown): number[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => normalizeNumbers(item));
  }

  const parsed = parseNumberInput(value);
  return parsed == null ? [] : [parsed];
}

function updateFilterValue(
  state: Record<string, string>,
  key: string,
  nextValue: string,
) {
  const next = { ...state };

  if (nextValue.trim()) {
    next[key] = nextValue;
  } else {
    delete next[key];
  }

  return next;
}

function updateFilterRecord(
  state: Record<string, Record<string, FilterBarMultiFilterMode>>,
  key: string,
  nextValue: Record<string, FilterBarMultiFilterMode>,
) {
  const next = { ...state };

  if (Object.keys(nextValue).length > 0) {
    next[key] = nextValue;
  } else {
    delete next[key];
  }

  return next;
}

function updateNumberFilterValue(
  state: Record<string, FilterBarNumberValue>,
  key: string,
  nextValue: FilterBarNumberValue,
) {
  const next = { ...state };
  const hasMin = String(nextValue.min ?? "").trim() !== "";
  const hasMax = String(nextValue.max ?? "").trim() !== "";

  if (hasMin || hasMax) {
    next[key] = nextValue;
  } else {
    delete next[key];
  }

  return next;
}

function pruneTextFilterState(
  state: Record<string, string>,
  filters: GeneratedFilter<any>[],
) {
  return pruneFilterState(
    state,
    filters,
    "text",
    (value) => !String(value ?? "").trim(),
  );
}

function pruneMultiFilterState(
  state: Record<string, Record<string, FilterBarMultiFilterMode>>,
  filters: GeneratedFilter<any>[],
) {
  // multi and nested-multi share the same state slot; allow either kind to
  // keep the entry alive.
  const allowed = new Set(
    filters
      .filter(
        (filter) => filter.kind === "multi" || filter.kind === "nested-multi",
      )
      .map((filter) => filter.column.key),
  );
  return Object.fromEntries(
    Object.entries(state).filter(
      ([key, value]) => allowed.has(key) && Object.keys(value).length > 0,
    ),
  );
}

function pruneNumberFilterState(
  state: Record<string, FilterBarNumberValue>,
  filters: GeneratedFilter<any>[],
) {
  const allowed = new Set(filters.filter((filter) => filter.kind === "number" || filter.kind === "duration").map((filter) => filter.column.key));
  return Object.fromEntries(
    Object.entries(state).filter(([key, value]) => allowed.has(key) && (String(value.min ?? "").trim() || String(value.max ?? "").trim())),
  );
}

const durationUnitMs: Record<FilterBarDurationUnit, number> = {
  ns: 1e-6,
  us: 1e-3,
  ms: 1,
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
};

function boundedOperand(value: unknown, selectedUnit?: FilterBarDurationUnit, storageUnit?: FilterBarDurationUnit): number | null {
  const parsed = parseNumberInput(value);
  if (parsed == null) return null;
  return parsed * durationUnitMs[selectedUnit ?? storageUnit ?? "ms"] / durationUnitMs[storageUnit ?? "ms"];
}

function pruneFilterState<T>(
  state: Record<string, T>,
  filters: GeneratedFilter<any>[],
  kind: GeneratedFilter<any>["kind"],
  isEmpty: (value: T) => boolean,
) {
  const allowed = new Set(
    filters
      .filter((filter) => filter.kind === kind)
      .map((filter) => filter.column.key),
  );
  return Object.fromEntries(
    Object.entries(state).filter(
      ([key, value]) => allowed.has(key) && !isEmpty(value),
    ),
  ) as Record<string, T>;
}

function formatCell(value: unknown): ReactNode {
  if (value == null || value === "") {
    return <span className="text-muted-foreground">—</span>;
  }
  if (typeof value === "boolean") return value ? "True" : "False";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

// Groups flat key=value tokens by key for the nested-multi tag filter.
// Tokens without a separator land in a synthetic "" group rendered as
// "Other" by the filter UI.
function groupTagOptions(
  options: MultiSelectOption[],
  separator: string,
): Array<{ groupKey: string; label?: string; options: MultiSelectOption[] }> {
  const byKey = new Map<string, MultiSelectOption[]>();
  for (const option of options) {
    const { key } = splitTagToken(option.value, separator);
    const list = byKey.get(key) ?? [];
    list.push(option);
    byKey.set(key, list);
  }
  return Array.from(byKey.entries())
    .sort(([a], [b]) => {
      // Bare-tag bucket sinks to the bottom; otherwise alphabetical.
      if (a === "" && b !== "") return 1;
      if (b === "" && a !== "") return -1;
      return a.localeCompare(b);
    })
    .map(([groupKey, groupOptions]) => ({
      groupKey,
      label: groupKey === "" ? "Other" : groupKey,
      options: groupOptions,
    }));
}

function applyKindDefaults<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
  timestampFormat: TimestampFormat | undefined,
): DataTableColumn<T> {
  if (!column.kind) return column;

  if (column.kind === "timestamp") {
    const format = timestampFormat ?? "iso";
    return {
      ...column,
      render:
        column.render ??
        ((value) => (
          <Timestamp
            value={value}
            format={format}
            showTitleOnHover={column.timestamp?.alwaysShowFullOnHover !== false}
          />
        )),
      sortValue:
        column.sortValue ??
        ((value) => parseTimestamp(value)?.getTime() ?? null),
      filterValue:
        column.filterValue ??
        ((value) => {
          const parsed = parseTimestamp(value);
          return parsed ? parsed.toISOString() : "";
        }),
    };
  }

  if (column.kind === "tags") {
    const opts = column.tags;
    const separator = opts?.separator ?? "=";
    return {
      ...column,
      render:
        column.render ??
        ((value) => (
          <TagList
            tags={normalizeTags(value as TagsValue, separator)}
            maxVisible={opts?.maxVisible ?? 3}
          />
        )),
      filterValue:
        column.filterValue ??
        ((value) => tagFilterTokens(value as TagsValue, separator)),
      sortValue:
        column.sortValue ??
        ((value) => tagFilterTokens(value as TagsValue, separator).length),
    };
  }

  if (column.kind === "status") {
    const opts = column.status;
    const map = opts?.map ?? ((raw) => normalizeStatus(raw));
    return {
      ...column,
      render:
        column.render ??
        ((value, row) => {
          const status = map(value, row);
          if (!status) return <span className="text-muted-foreground">—</span>;
          const label = opts?.showLabel
            ? typeof value === "string"
              ? value
              : status
            : undefined;
          const title =
            opts?.title?.(value, row) ??
            (typeof value === "string" ? value : undefined);
          return (
            <StatusDot
              status={status}
              {...(label ? { label } : {})}
              {...(title ? { title } : {})}
            />
          );
        }),
      filterValue:
        column.filterValue ??
        ((value, row) => {
          const status = map(value, row);
          return status ?? "";
        }),
      sortValue: column.sortValue ?? ((value, row) => map(value, row) ?? ""),
    };
  }

  if (column.kind === "amount") {
    const opts = column.amount;
    if (!opts) {
      throw new Error(
        `DataTable column "${column.key}" has kind "amount" but no \`amount\` options; \`amount.format\` is required`,
      );
    }
    return {
      ...column,
      align: column.align ?? "right",
      render:
        column.render ??
        ((value, row) => {
          if (value != null && typeof value !== "number" && typeof value !== "string") {
            throw new Error(
              `DataTable column "${column.key}" has kind "amount" but a row holds ${typeof value}; expected a number, a decimal string, null or undefined`,
            );
          }
          const currency =
            typeof opts.currency === "function"
              ? opts.currency(row)
              : opts.currency;
          return (
            <Money
              value={value}
              format={opts.format}
              {...(opts.sign ? { sign: opts.sign } : {})}
              {...(currency !== undefined ? { currency } : {})}
              {...(opts.placeholder !== undefined
                ? { placeholder: opts.placeholder }
                : {})}
            />
          );
        }),
      sortValue:
        column.sortValue ??
        ((value) => (value == null ? null : Number(value))),
    };
  }

  return column;
}


function columnStyle<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
  widths: Record<string, number>,
  // Widths measured once when virtualization turned on. A width the reader
  // dragged always wins over a measured one.
  pinned: Record<string, number> = {},
): CSSProperties | undefined {
  const resized = widths[column.key];
  const chars = columnChars(column, "widthChars");
  if (!resized && chars !== null) return { width: `${chars}ch` };
  const width = resized ?? pinned[column.key];
  return width ? { width: boundedWidthCss(column, width) } : undefined;
}

function measureColumnContentWidth<T extends Record<string, unknown>>(
  table: HTMLTableElement,
  columnIndex: number,
  column: DataTableColumn<T>,
) {
  const cells = Array.from(table.querySelectorAll("th, td")).filter(
    (cell): cell is HTMLTableCellElement =>
      cell instanceof HTMLTableCellElement &&
      cell.cellIndex === columnIndex &&
      cell.colSpan === 1,
  );

  const measured = cells.reduce((current, cell) => {
    const horizontalPadding = getHorizontalPadding(cell);
    const contentWidths = Array.from(cell.children).map((child) =>
      child instanceof HTMLElement ? child.scrollWidth + horizontalPadding : 0,
    );
    return Math.max(current, cell.scrollWidth, ...contentWidths);
  }, 0);

  return clampColumnWidth(
    column,
    measured || defaultColumnWidth(column),
    charWidthFor(column, table),
  );
}

function getHorizontalPadding(element: HTMLElement) {
  if (typeof window === "undefined") return 0;
  const styles = window.getComputedStyle(element);
  return (
    parseCssPixelValue(styles.paddingLeft) +
    parseCssPixelValue(styles.paddingRight)
  );
}

function parseCssPixelValue(value: string) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function readStoredColumnWidths<T extends Record<string, unknown>>(
  storageKey: string,
  columns: DataTableColumn<T>[],
): Record<string, number> {
  if (typeof window === "undefined") return {};

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return {};

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return {};

    return pruneColumnWidths(parsed as Record<string, unknown>, columns);
  } catch {
    return {};
  }
}

function writeStoredColumnWidths(
  storageKey: string,
  widths: Record<string, number>,
) {
  if (typeof window === "undefined") return;

  try {
    if (Object.keys(widths).length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(widths));
    }
  } catch {}
}

// Stored visibility is a diff against the defaults: `true` hides a column that
// is not default-hidden, `false` shows one that is.
function readStoredHiddenColumns<T extends Record<string, unknown>>(
  storageKey: string,
  columns: DataTableColumn<T>[],
  defaultHidden: ReadonlySet<string>,
): Record<string, boolean> {
  const defaults = pruneHiddenColumns({}, columns, defaultHidden);
  if (typeof window === "undefined") return defaults;

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return defaults;

    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
      return defaults;

    return pruneHiddenColumns(
      parsed as Record<string, unknown>,
      columns,
      defaultHidden,
    );
  } catch {
    return defaults;
  }
}

function writeStoredHiddenColumns(
  storageKey: string,
  hiddenColumns: Record<string, boolean>,
  defaultHidden: ReadonlySet<string>,
) {
  if (typeof window === "undefined") return;

  const overrides = Object.fromEntries(
    Object.entries(hiddenColumns).filter(
      ([key, hidden]) => hidden !== defaultHidden.has(key),
    ),
  );
  try {
    if (Object.keys(overrides).length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(overrides));
    }
  } catch {}
}

function readStoredDensityOverride(storageKey: string): Density | undefined {
  if (typeof window === "undefined") return undefined;

  try {
    const raw = window.localStorage.getItem(storageKey);
    return isDensity(raw) ? raw : undefined;
  } catch {
    return undefined;
  }
}

function writeStoredDensityOverride(
  storageKey: string,
  density: Density | undefined,
) {
  if (typeof window === "undefined") return;

  try {
    if (density) {
      window.localStorage.setItem(storageKey, density);
    } else {
      window.localStorage.removeItem(storageKey);
    }
  } catch {}
}

function isDensity(value: unknown): value is Density {
  return value === "compact" || value === "comfortable" || value === "spacious";
}

function pruneColumnWidths<T extends Record<string, unknown>>(
  widths: Record<string, unknown>,
  columns: DataTableColumn<T>[],
): Record<string, number> {
  const byKey = new Map(columns.map((column) => [column.key, column]));
  const next: Record<string, number> = {};

  for (const [key, width] of Object.entries(widths)) {
    const column = byKey.get(key);
    if (!column || typeof width !== "number" || !Number.isFinite(width))
      continue;

    next[key] = clampColumnWidth(column, width, null);
  }

  return next;
}

// Returns the effective map for the current columns: default-hidden hideable
// columns start `true`, then `hiddenColumns` overlays them. `false` is kept
// only for a default-hidden column the viewer chose to show.
function pruneHiddenColumns<T extends Record<string, unknown>>(
  hiddenColumns: Record<string, unknown>,
  columns: DataTableColumn<T>[],
  defaultHidden: ReadonlySet<string>,
): Record<string, boolean> {
  const hideable = columns.filter(isColumnHideable);
  const hideableKeys = new Set(hideable.map((column) => column.key));
  const next: Record<string, boolean> = {};

  for (const key of defaultHidden) {
    if (hideableKeys.has(key)) next[key] = true;
  }
  for (const [key, hidden] of Object.entries(hiddenColumns)) {
    if (!hideableKeys.has(key)) continue;
    if (hidden === true) next[key] = true;
    else if (hidden === false && defaultHidden.has(key)) next[key] = false;
  }

  const visibleHideableCount = hideable.filter(
    (column) => next[column.key] !== true,
  ).length;
  if (hideable.length > 0 && visibleHideableCount === 0) {
    const firstKey = hideable[0]!.key;
    if (defaultHidden.has(firstKey)) next[firstKey] = false;
    else delete next[firstKey];
  }

  return next;
}

function sameColumnWidths(
  left: Record<string, number>,
  right: Record<string, number>,
) {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(right, key) &&
        left[key] === right[key],
    )
  );
}

function sameHiddenColumns(
  left: Record<string, boolean>,
  right: Record<string, boolean>,
) {
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(right, key) &&
        left[key] === right[key],
    )
  );
}

function defaultColumnWidth<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
) {
  if (column.grow) return DEFAULT_GROW_COLUMN_WIDTH;
  if (column.shrink) return DEFAULT_SHRINK_COLUMN_WIDTH;
  return DEFAULT_COLUMN_WIDTH;
}

// `charWidthPx` is the measured width of one character in the table font. It is
// null when there is nothing to measure against: the column has no character
// bound, or the caller is restoring a stored width with no DOM, where
// `boundedWidthCss` applies the character bound at render instead.
function clampColumnWidth<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
  width: number,
  charWidthPx: number | null,
) {
  const minWidth = column.minWidth ?? DEFAULT_COLUMN_MIN_WIDTH;
  const chars = columnMaxWidthChars(column);
  const bounds = [
    column.maxWidth != null && Number.isFinite(column.maxWidth)
      ? column.maxWidth
      : Infinity,
    chars !== null && charWidthPx !== null ? chars * charWidthPx : Infinity,
  ];
  const maxWidth = Math.min(...bounds);
  const minimum = Number.isFinite(minWidth)
    ? Math.max(1, minWidth)
    : DEFAULT_COLUMN_MIN_WIDTH;
  const maximum = Number.isFinite(maxWidth)
    ? Math.max(minimum, maxWidth)
    : Infinity;

  return Math.round(Math.max(minimum, Math.min(maximum, width)));
}

function getNumericFilterBounds<T extends Record<string, unknown>>(
  rows: InternalRow<T>[],
  column: DataTableColumn<T>,
) {
  const values = rows.flatMap((record) =>
    collectFilterValues(getFilterCandidate(record.row, column)),
  );
  const populated = values.filter(hasFilterValue);
  const numericValues = populated
    .map((value) => parseNumberInput(value))
    .filter((value) => value != null);

  if (populated.length === 0 || numericValues.length !== populated.length) {
    return null;
  }

  return {
    min: Math.min(...numericValues),
    max: Math.max(...numericValues),
    step: inferNumericStep(numericValues),
  };
}

function collectFilterValues(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => collectFilterValues(item));
  }

  return [value];
}

function hasFilterValue(value: unknown) {
  return value != null && !(typeof value === "string" && value.trim() === "");
}

function parseNumberInput(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) return null;

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function inferNumericStep(values: number[]) {
  if (values.every(Number.isInteger)) {
    return 1;
  }

  const maxFractionDigits = values.reduce((current, value) => {
    const [, fraction = ""] = String(value).split(".");
    return Math.max(current, fraction.length);
  }, 0);

  return 10 ** -Math.min(maxFractionDigits || 2, 6);
}

function alignmentClass(align?: DataTableColumn["align"]) {
  // Right-aligned columns hold figures, and figures only line up in
  // tabular-nums.
  if (align === "right") return "text-right tabular-nums";
  if (align === "center") return "text-center";
  return "text-left";
}

function headerAlignmentClass(align?: DataTableColumn["align"]) {
  if (align === "right") return "justify-end";
  if (align === "center") return "justify-center";
  return "justify-start";
}

function loadingSkeletonWidth(index: number) {
  return ["w-24", "w-40", "w-28", "w-56", "w-32", "w-48"][index % 6];
}

// An auto-layout column is only ever as wide as its widest cell, so the width a
// cell is allowed to ask for has to be bounded somewhere or one long value
// pins the column to its own text and pushes the table sideways. It belongs on
// the cell rather than on the content: max-width bounds what a column asks for
// without clipping what it is finally given, so the content can fill a column
// that leftover space made wider instead of truncating with room to spare.
// A grow column asks for nothing and lives on the leftovers, with the minimum
// keeping it from collapsing when the other columns already fill the table.
function cellSizingStyle<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
  width: number | undefined,
): CSSProperties {
  const chars = columnMaxWidthChars(column);
  if (width !== undefined) return { maxWidth: boundedWidthCss(column, width) };
  const fixed = columnChars(column, "widthChars");
  if (fixed !== null) return { minWidth: `${fixed}ch`, maxWidth: `${fixed}ch` };
  if (column.grow) {
    return {
      maxWidth: "0px",
      minWidth: column.minWidth ?? DEFAULT_GROW_COLUMN_WIDTH,
    };
  }
  if (chars !== null) {
    return {
      maxWidth:
        column.maxWidth == null
          ? `${chars}ch`
          : `min(${column.maxWidth}px, ${chars}ch)`,
    };
  }
  return {
    maxWidth:
      column.maxWidth ??
      (column.shrink ? DEFAULT_SHRINK_CELL_MAX_WIDTH : DEFAULT_CELL_MAX_WIDTH),
  };
}

// Widths in characters depend on the table's font, so they are validated where
// they are read: an unusable value fails here instead of producing a column
// that is silently unbounded.
const columnMaxWidthChars = <T extends Record<string, unknown>>(column: DataTableColumn<T>) =>
  columnChars(column, "maxWidthChars");

function columnChars<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
  option: "widthChars" | "maxWidthChars",
): number | null {
  const chars = column[option];
  if (chars === undefined) return null;
  if (!Number.isFinite(chars) || chars <= 0) {
    throw new Error(
      `DataTable column "${column.key}" ${option} must be a positive number, got ${chars}`,
    );
  }
  return chars;
}

// A fixed pixel width (dragged, persisted or pinned) that still honours the
// column's character bound. The bound stays in CSS so a width restored from
// storage is capped by the live font without measuring anything.
function boundedWidthCss<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
  width: number,
): string {
  const chars = columnMaxWidthChars(column);
  return chars === null ? `${width}px` : `min(${width}px, ${chars}ch)`;
}

// Pixel width of one "0" in the font `container` renders its text in: a hidden
// probe is sized `100ch`, so the browser resolves the ch unit exactly as it does
// for the cell's `max-width: Nch`. A zero width (detached or display:none table)
// cannot bound anything and is an error, not a reason to skip the bound.
const CHAR_PROBE_COUNT = 100;
function measureCharWidthPx(container: Element): number {
  const probe = document.createElement("span");
  probe.setAttribute("data-ch-probe", "");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;height:0;width:${CHAR_PROBE_COUNT}ch`;
  container.appendChild(probe);
  const width = probe.getBoundingClientRect().width / CHAR_PROBE_COUNT;
  probe.remove();
  if (!(width > 0)) {
    throw new Error(
      `DataTable could not measure the character width of the table font (probe width ${width}); the table is not laid out`,
    );
  }
  return width;
}

// The character width needed to clamp `column` in pixels, or null when the
// column has no character bound and nothing needs measuring.
function charWidthFor<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
  container: Element | null,
): number | null {
  if (columnMaxWidthChars(column) === null) return null;
  if (!container) {
    throw new Error(
      `DataTable column "${column.key}" has maxWidthChars but no table to measure the character width in`,
    );
  }
  return measureCharWidthPx(container);
}

function cellContentClassName<T extends Record<string, unknown>>(
  column: DataTableColumn<T>,
): TdHTMLAttributes<HTMLTableCellElement>["className"] {
  // An amount is never clipped to an ellipsis: a truncated figure reads as a
  // different, smaller number.
  if (column.kind === "amount") return "w-full min-w-0 whitespace-nowrap";
  return cn("w-full min-w-0 truncate", column.shrink && "whitespace-nowrap");
}

export function DataTable<T extends Record<string, unknown>>({
  theme: themeProp,
  onThemeChange,
  showThemeControl = false,
  showFullscreenControl = false,
  fullscreenTitle = "Table",
  fullscreenButtonLabel = "Open table full screen",
  className,
  filterBarProps,
  scrollContainerRef,
  ...inner
}: DataTableProps<T>) {
  const providerTheme = useOptionalTheme();
  const themeControlled = onThemeChange !== undefined;
  // A pick from the table's own theme menu while uncontrolled. It is remembered
  // against the `theme` prop it was made under, so a changed prop (or a
  // provider toggle when there is no prop) is never shadowed by a stale pick.
  const [menuPick, setMenuPick] = useState<{
    base: Theme | undefined;
    value: Theme;
  } | null>(null);
  const themeValue: Theme | undefined =
    !themeControlled && menuPick && menuPick.base === themeProp
      ? menuPick.value
      : themeProp;
  const resolvedTheme = useResolvedTheme(themeValue);
  const themeMenuValue: Theme = themeValue ?? providerTheme?.theme ?? "system";
  const handleThemeChange = (next: Theme) => {
    if (!themeControlled) setMenuPick({ base: themeProp, value: next });
    onThemeChange?.(next);
  };
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const renderTable = ({ inFullscreen }: { inFullscreen: boolean }) => {
    const showFullscreenButton = showFullscreenControl && !inFullscreen;
    const callerTrailing = filterBarProps?.trailing;
    const mergedFilterBarProps = showFullscreenButton
      ? {
          ...filterBarProps,
          trailing: (
            <>
              {callerTrailing}
              <FullscreenButton
                label={fullscreenButtonLabel}
                onClick={() => setFullscreenOpen(true)}
              />
            </>
          ),
        }
      : filterBarProps;
    // Both copies stay mounted while the modal is open, so exactly one of them
    // may hold the caller's scroll ref: handing it to both makes the last one
    // mounted the winner and nulls it when the modal unmounts, which leaves a
    // caller pinning a live tail writing to an element nobody is looking at.
    // The visible copy is the fullscreen one precisely when the modal is open.
    const ownsScroll = inFullscreen === fullscreenOpen;
    return (
      <DataTableInner
        {...(inner as DataTableInnerProps<T>)}
        {...(ownsScroll && scrollContainerRef ? { scrollContainerRef } : {})}
        {...(mergedFilterBarProps
          ? { filterBarProps: mergedFilterBarProps }
          : {})}
        themeMenuValue={themeMenuValue}
        showThemeControl={showThemeControl}
        onThemeChange={handleThemeChange}
      />
    );
  };

  return (
    <div
      data-theme={resolvedTheme}
      className={cn("flex min-h-0 flex-1 flex-col text-foreground", className)}
    >
      {renderTable({ inFullscreen: false })}
      {showFullscreenControl && (
        <Modal
          open={fullscreenOpen}
          onClose={() => setFullscreenOpen(false)}
          title={fullscreenTitle}
          size="full"
          className="h-[95vh]"
        >
          <div
            data-theme={resolvedTheme}
            className="flex h-full min-h-0 flex-col bg-background text-foreground"
          >
            {renderTable({ inFullscreen: true })}
          </div>
        </Modal>
      )}
    </div>
  );
}

function FullscreenButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-input bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      onClick={onClick}
    >
      <Icon icon={UiFullscreen} className="text-sm" />
    </button>
  );
}
