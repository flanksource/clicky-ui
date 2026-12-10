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
export function AccordionArray({
  field,
  ctx,
  readOnly,
  toolbar,
}: {
  field: FieldControl;
  ctx: RenderContext;
  readOnly: boolean;
  /** List-level actions for the summary line; see AccordionList. */
  toolbar?: ReactNode;
}) {
  const items = Array.isArray(field.value) ? field.value : [];
  const { rows: previewRows } = useArrayRows(ctx.presentation ? field.value : undefined);
  const itemSchema = field.itemSchema ?? { type: "object" };
  const spec = field.itemSpec ?? resolveItemSpec(field.schema, itemSchema);
  const emptyCopy = emptyItemsCopy(spec, field.schema);
  const emptyLine = emptyListLine(spec, items.length);
  // A small form packs its rows as tightly as its inputs; the list follows.
  const compact = ctx.size === "xs" || ctx.size === "sm";
  // The array's help mode governs its whole subtree. Without this the fields
  // inside an expanded row keep the form-level default, so an accordion that
  // resolved to "hover" would still stack a two-line paragraph under every
  // control — the exact height the summary rows exist to reclaim.
  const childCtx: RenderContext = {
    ...ctx,
    readOnly,
    depth: ctx.depth + 1,
    ...(field.preserveItemFieldOrder ? { sortMode: "schema" } : {}),
    ...(field.helpDisplay
      ? { layout: { ...ctx.layout, help: field.helpDisplay } }
      : {}),
  };

  function summaryFor(item: unknown, index: number) {
    return (
      field.itemSummary?.({ item, index }) ??
      itemSummaryFor({ item, index, spec, itemSchema })
    );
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
    const summary = summaryFor(item, index);
    return (
      <>
        {summary.glyph ? <ItemGlyph glyph={summary.glyph} /> : <ItemIcon icon={field.itemIcon} />}
        <span className={cn("shrink-0 font-medium", labelSizeClass[ctx.size])}>{summary.title}</span>
        <ItemBadge badge={summary.badge} compact={compact} />
        <ItemBadges badges={summary.badges} compact={compact} />
        {summary.flagged && <RequiredMark />}
        {summary.summary && (
          <code className="truncate font-mono text-xs text-muted-foreground">
            {summary.summary}
          </code>
        )}
        {!open && (
          <ItemErrorMark
            count={errorCountUnderInstancePath(
              ctx.errors,
              appendInstancePath(ctx.instancePath, index),
            )}
          />
        )}
      </>
    );
  }

  if (ctx.presentation)
    return (
      <div className="min-w-0 space-y-1">
        {emptyLine !== undefined && <div className="text-xs text-muted-foreground">{emptyLine}</div>}
        {previewRows.map(({ item, key }, index) => (
          <div
            key={key}
            className={cn(
              "flex min-w-0 flex-wrap items-center gap-2 rounded px-2 py-1 even:bg-muted/40",
              controlMinHeightClass[ctx.size],
            )}
          >
            {renderSummary({ item, index, open: false })}
          </div>
        ))}
        {items.length === 0 && emptyCopy && (
          <p className="text-xs text-muted-foreground">{emptyCopy}</p>
        )}
      </div>
    );

  // While a field filter is active the list shows only the items that hold a
  // match, each open on its (filtered) fields: a collapsed item would hide the
  // very fields the filter found. Edits commit to the item's own index.
  if (ctx.fieldFilter) {
    return (
      <div className="flex min-w-0 flex-col gap-2" data-jsf-filtered-items="">
        {items.map((item, index) =>
          itemMatchesFilter({ itemSchema, item, filter: ctx.fieldFilter }) ? (
            <section
              key={index}
              aria-label={summaryFor(item, index).title}
              className="min-w-0 rounded-md border border-border p-2"
            >
              <div className={cn("flex min-w-0 items-center gap-2", controlMinHeightClass[ctx.size])}>
                {renderSummary({ item, index, open: true })}
                {field.itemHeader?.(item)}
              </div>
              {ctx.render.renderFieldNodes(
                {
                  key: `${field.key}[${index}]`,
                  prop: itemSchema,
                  required: false,
                  value: item,
                  onChange: (next) => field.onChange(setIndex(items, index, next)),
                  instancePath: appendInstancePath(ctx.instancePath, index),
                },
                childCtx,
              )?.value ?? null}
            </section>
          ) : null,
        )}
      </div>
    );
  }

  return (
    <AccordionList<unknown>
      items={items}
      onChange={(next) => field.onChange(arrayValue(field, next))}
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
      allowDuplicate={itemActionsAllow(spec, "duplicate")}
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
      renderBody={({ item, index, onChange }) =>
        // Recurse through the shared pipeline so consumer pre/post extensions
        // still apply to the item and its properties.
        ctx.render.renderFieldNodes(
          {
            key: `${field.key}[${index}]`,
            prop: itemSchema,
            required: false,
            value: item,
            onChange,
            instancePath: appendInstancePath(ctx.instancePath, index),
          },
          childCtx,
        )?.value ?? null
      }
    />
  );
}
