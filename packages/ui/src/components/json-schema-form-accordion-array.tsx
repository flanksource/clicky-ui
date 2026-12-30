import type { ReactNode } from "react";
import { AccordionList } from "./AccordionList";
import {
  appendInstancePath,
  errorCountUnderInstancePath,
} from "./json-schema-form-errors";
import {
  ItemBadge,
  ItemBadges,
  ItemErrorMark,
  ItemGlyph,
  ItemIcon,
  RequiredMark,
} from "./json-schema-form-item-row";
import {
  addItemLabel,
  emptyItemsCopy,
  itemActionsAllow,
  emptyListLine,
  itemSummaryFor,
  resolveItemSpec,
  withBranchIcon,
} from "./json-schema-form-item-summary";
import {
  arrayValue,
  canAddItem,
  canRemoveItem,
  fieldInputId,
  seedFromSchema,
} from "./json-schema-form-utils";
import { cn } from "../lib/utils";
import { setIndex } from "../lib/collections";
import { itemMatchesFilter } from "./json-schema-form-filter";
import { controlMinHeightClass, labelSizeClass } from "./json-schema-form-size";
import type { FieldControl, RenderContext } from "./json-schema-form-types";
import { useArrayRows } from "./json-schema-form-array-rows";

// AccordionArray is the JsonSchemaForm adapter over AccordionList: it turns
// `x-item` into row content and the schema's item into a recursive sub-form, and
// owns nothing structural. Everything about the interaction — one row open at a
// time, roving focus, the add row that doubles as the empty state — lives in
// AccordionList, which knows nothing about JSON Schema.
type AccordionArrayProps = { field: FieldControl; ctx: RenderContext; readOnly: boolean };

export function UnionAccordionArray(props: AccordionArrayProps) {
  const rowState = useArrayRows(props.field.value);
  return <AccordionArray {...props} rowState={rowState} />;
}

export function AccordionArray({
  field,
  ctx,
  readOnly,
  toolbar,
  rowState,
}: AccordionArrayProps & {
  rowState: ReturnType<typeof useArrayRows>;
  /** List-level actions for the summary line; see AccordionList. */
  toolbar?: ReactNode;
}) {
  const items = Array.isArray(field.value) ? field.value : [];
  const { rows: itemRows, rememberRows, rememberItems } = rowState;
  const itemSchema = field.itemSchema ?? { type: "object" };
  const spec = field.itemSpec ?? resolveItemSpec(field.schema, itemSchema);
  const emptyCopy = emptyItemsCopy(spec, field.schema);
  const emptyLine = emptyListLine(spec, items.length);
  // A small form packs its rows as tightly as its inputs; the list follows.
  const compact = ctx.size === "xs" || ctx.size === "sm";
  const childCtx = accordionItemContext({ field, ctx, readOnly });

  function summaryFor(item: unknown, index: number) {
    const custom = field.itemSummary?.({ item, index });
    return custom ? withBranchIcon(custom, itemSchema, item) : itemSummaryFor({ item, index, spec, itemSchema });
  }

  function renderSummary({
    item,
    index,
    open,
  }: {
    item: unknown;
    index: number;
    open: boolean;
  }) {
    return (
      <AccordionItemSummary
        summary={summaryFor(item, index)}
        icon={field.itemIcon}
        size={ctx.size}
        compact={compact}
        errorCount={open ? 0 : errorCountUnderInstancePath(ctx.errors, appendInstancePath(ctx.instancePath, index))}
      />
    );
  }

  if (ctx.presentation) {
    return (
      <AccordionArrayPreview
        rows={itemRows}
        size={ctx.size}
        summary={emptyLine}
        emptyCopy={emptyCopy}
        renderSummary={renderSummary}
      />
    );
  }

  const renderItem = ({ item, index, onChange }: {
    item: unknown;
    index: number;
    onChange: FieldControl["onChange"];
  }) => {
    const row = itemRows[index];
    if (!row) throw new Error(`Missing accordion item at index ${index}`);
    return ctx.render.renderFieldNodes(
      {
        key: `${field.key}[${index}]`,
        prop: itemSchema,
        required: false,
        value: item,
        onChange: (next) => {
          rememberRows(setIndex(itemRows, index, { ...row, item: next }));
          onChange(next);
        },
        instancePath: appendInstancePath(ctx.instancePath, index),
      },
      { ...childCtx, memory: row.memory },
    )?.value ?? null;
  };

  if (ctx.fieldFilter) {
    return (
      <FilteredAccordionItems
        rows={itemRows}
        fieldFilter={ctx.fieldFilter}
        itemSchema={itemSchema}
        size={ctx.size}
        summaryFor={summaryFor}
        renderSummary={renderSummary}
        itemHeader={field.itemHeader}
        renderItem={renderItem}
        onChange={(index, item) => field.onChange(setIndex(items, index, item))}
      />
    );
  }

  return (
    <AccordionList<unknown>
      items={items}
      onChange={(next) => { rememberItems(next); field.onChange(arrayValue(field, next)); }}
      {...(emptyLine !== undefined ? { summary: emptyLine } : {})}
      {...(toolbar !== undefined ? { toolbar } : {})}
      size={ctx.size}
      density={compact ? "compact" : "comfortable"}
      readOnly={readOnly}
      itemId={(index) =>
        fieldInputId(appendInstancePath(ctx.instancePath, index), ctx.idPrefix)
      }
      // The panel's controls are the form's own inputs; anything else focusable
      // inside an item (a help disclosure, a remove button on a nested array)
      // would otherwise win the caret on add.
      focusSelector="[data-jsf-input]"
      itemLabel={({ item, index }) => summaryFor(item, index).title}
      allowReorder={itemActionsAllow(spec, "reorder")}
      allowDuplicate={itemActionsAllow(spec, "duplicate") && canAddItem(field, items.length)}
      allowRemove={itemActionsAllow(spec, "remove") && canRemoveItem(field, items.length)}
      // AccordionList shows its add row only when it is given something to
      // create, so withholding onCreate at maxItems is how the bound reaches it.
      {...(canAddItem(field, items.length)
        ? { onCreate: () => seedFromSchema(itemSchema) }
        : {})}
      addLabel={addItemLabel(spec)}
      {...(emptyCopy ? { addDescription: emptyCopy } : {})}
      renderHeader={renderSummary}
      {...(field.itemHeader ? { renderMeta: ({ item }) => field.itemHeader?.(item) } : {})}
      renderBody={renderItem}
    />
  );
}

function FilteredAccordionItems({
  rows, fieldFilter, itemSchema, size, summaryFor, renderSummary, itemHeader, renderItem, onChange,
}: {
  rows: ReturnType<typeof useArrayRows>["rows"];
  fieldFilter: string;
  itemSchema: NonNullable<FieldControl["itemSchema"]>;
  size: RenderContext["size"];
  summaryFor: (item: unknown, index: number) => { title: string };
  renderSummary: (row: { item: unknown; index: number; open: boolean }) => ReactNode;
  itemHeader: FieldControl["itemHeader"];
  renderItem: (row: { item: unknown; index: number; onChange: FieldControl["onChange"] }) => ReactNode;
  onChange: (index: number, item: unknown) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2" data-jsf-filtered-items="">
      {rows.map(({ item, key }, index) =>
        itemMatchesFilter({ itemSchema, item, filter: fieldFilter }) ? (
          <section
            key={key}
            aria-label={summaryFor(item, index).title}
            className="min-w-0 rounded-md border border-border p-2"
          >
            <div className={cn("flex min-w-0 items-center gap-2", controlMinHeightClass[size])}>
              {renderSummary({ item, index, open: true })}
              {itemHeader?.(item)}
            </div>
            {renderItem({ item, index, onChange: (next) => onChange(index, next) })}
          </section>
        ) : null,
      )}
    </div>
  );
}

function AccordionItemSummary({
  summary, icon, size, compact, errorCount,
}: {
  summary: ReturnType<typeof itemSummaryFor>;
  icon: FieldControl["itemIcon"];
  size: RenderContext["size"];
  compact: boolean;
  errorCount: number;
}) {
  return (
    <>
      {summary.glyph ? <ItemGlyph glyph={summary.glyph} /> : <ItemIcon icon={icon} />}
      {/* A narrow row gives up the summary and badges before the title. */}
      <span className={cn("min-w-0 truncate font-medium", labelSizeClass[size])}>{summary.title}</span>
      {(summary.badge || !!summary.badges?.length) && (
        <span className="flex min-w-0 shrink-[999] items-center gap-1.5 overflow-hidden">
          <ItemBadge badge={summary.badge} compact={compact} />
          <ItemBadges badges={summary.badges} compact={compact} />
        </span>
      )}
      {summary.flagged && <RequiredMark />}
      {summary.summary && (
        <code className="min-w-0 shrink-[999] truncate font-mono text-xs text-muted-foreground">
          {summary.summary}
        </code>
      )}
      <ItemErrorMark count={errorCount} />
    </>
  );
}

function AccordionArrayPreview({
  rows, size, summary, emptyCopy, renderSummary,
}: {
  rows: ReturnType<typeof useArrayRows>["rows"];
  size: RenderContext["size"];
  summary: string | undefined;
  emptyCopy: string | undefined;
  renderSummary: (row: { item: unknown; index: number; open: boolean }) => ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1">
      {summary !== undefined && <div className="text-xs text-muted-foreground">{summary}</div>}
      {rows.map(({ item, key }, index) => (
        <div
          key={key}
          className={cn(
            "flex min-w-0 flex-wrap items-center gap-2 rounded px-2 py-1 even:bg-muted/40",
            controlMinHeightClass[size],
          )}
        >
          {renderSummary({ item, index, open: false })}
        </div>
      ))}
      {rows.length === 0 && emptyCopy && <p className="text-xs text-muted-foreground">{emptyCopy}</p>}
    </div>
  );
}

function accordionItemContext({ field, ctx, readOnly }: {
  field: FieldControl;
  ctx: RenderContext;
  readOnly: boolean;
}): RenderContext {
  // The array's help mode governs its whole subtree. Without this the fields
  // inside an expanded row keep the form-level default, so an accordion that
  // resolved to "hover" would still stack a two-line paragraph under every
  // control — the exact height the summary rows exist to reclaim.
  return {
    ...ctx,
    readOnly,
    depth: ctx.depth + 1,
    ...(field.preserveItemFieldOrder ? { sortMode: "schema" } : {}),
    ...(field.helpDisplay
      ? { layout: { ...ctx.layout, help: field.helpDisplay } }
      : {}),
  };
}
