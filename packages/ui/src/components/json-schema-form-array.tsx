import { moveItem, removeIndex, setIndex } from "../lib/collections";
import { cn } from "../lib/utils";
import { Icon } from "../data/Icon";
import { FilterPill } from "../data/FilterPill";
import { UiAdd } from "../icons";
import { Button } from "./button";
import { ItemActions } from "./ItemActions";
import {
  controlMinHeightClass,
  fieldInnerGapClass,
  inputSizeClass,
  type FormSize,
} from "./json-schema-form-size";
import { CardsArray } from "./json-schema-form-cards-array";
import { FieldsGrid } from "./json-schema-form-layout";
import { scalarItemsType } from "./json-schema-form-resolve";
import { appendInstancePath } from "./json-schema-form-errors";
import { useArrayRows } from "./json-schema-form-array-rows";
import { itemMatchesFilter } from "./json-schema-form-filter";
import { ObjectArrayView } from "./json-schema-form-object-array-view";
import { UnionAccordionArray } from "./json-schema-form-accordion-array";
import { objectUnionBranches } from "./json-schema-form-union-model";
import { TagsComboboxControl } from "./json-schema-form-tags-combobox";
import {
  arrayValue,
  canAddItem,
  canRemoveItem,
  hasObjectItemProperties,
  seedFromSchema,
  toStringArray,
} from "./json-schema-form-utils";
import type {
  FieldControl,
  FieldOption,
  RenderContext,
} from "./json-schema-form-types";

// A comma is the second commit key in every tag list, and what a pasted list is
// split on. Newlines split too — see splitOnComboboxSeparators.
const TAG_SEPARATORS = [","];

// A compact list is a tag list of strings — free text, or a string enum's choices.
function assertCompactList(field: FieldControl, scalarType: ReturnType<typeof scalarItemsType>) {
  const stringEnumItems =
    field.itemSchema?.enum !== undefined &&
    field.itemSchema.enum.every((choice) => typeof choice === "string");
  if (scalarType !== "string" && !stringEnumItems) {
    throw new Error(`${field.key} uses x-array-display list without string items`);
  }
  if (Array.isArray(field.value) && field.value.some((item) => typeof item !== "string")) {
    throw new Error(`${field.key} compact list received a non-string value`);
  }
}

// ArrayControl routes an array to the control its items call for: a flat list of
// values (choices, scalars) is ONE tag combobox; object items are cards or a
// switchable grid / item-form view (ObjectArrayView); anything else — and the
// `x-array-display: stacked` opt-out — renders a control per item with add / remove /
// reorder. Recursion goes through ctx.render so this module never imports the
// renderer (no import cycle).
export function ArrayControl({
  field,
  fieldId,
  ctx,
}: {
  field: FieldControl;
  fieldId: string;
  ctx: RenderContext;
}) {
  // A read-only array marks its whole subtree non-editable: no add/remove/reorder
  // and item inputs disabled (a child the schema marks readOnly still renders as
  // a value span). A table shows every read-only cell as a value span instead;
  // see TableArray.
  const readOnly = ctx.readOnly || field.readOnly === true;
  const perItem = field.arrayDisplay === "stacked";
  if (field.arrayDisplay === "list") {
    assertCompactList(field, scalarItemsType(field.itemSchema));
  }
  if (isCompactArray(field)) {
    return (
      <CompactArray
        field={field}
        fieldId={fieldId}
        readOnly={readOnly}
        size={ctx.size}
      />
    );
  }
  // A union of object branches (a step list over many kinds) is a list of rows
  // whose body picks the branch: there is no shared column set for a grid, so
  // it is the item list, stacked or inline as the form lays out.
  if (!perItem && objectUnionBranches(field.itemSchema)) {
    return <UnionAccordionArray field={field} ctx={ctx} readOnly={readOnly} />;
  }
  // Object items render as a switchable view: the row grid while the item's
  // visible columns fit, the item list (one summary row per item, opening
  // into its form) once they do not — stacked in full, a ten-property item
  // costs ~700px of screen each. `x-layout: "table"` and
  // `x-array-display: "accordion"` pick the view it opens in; see
  // defaultArrayView. `x-array-display: "stacked"` opts back into the
  // per-item sub-form, except for cards.
  if (
    hasObjectItemProperties(field.itemSchema) &&
    (field.arrayDisplay === "cards" || !perItem)
  ) {
    return field.arrayDisplay === "cards" ? (
      <CardsArray field={field} ctx={ctx} readOnly={readOnly} />
    ) : (
      <ObjectArrayView field={field} ctx={ctx} readOnly={readOnly} />
    );
  }
  return (
    <StackedArray field={field} fieldId={fieldId} ctx={ctx} readOnly={readOnly} />
  );
}

// A list of choices is ONE control, not a stack of them: the enum item schema
// makes the whole array a multi-select whose committed values are pills, so
// the option set is discoverable in one dropdown instead of repeated per item.
// A flat list of scalars is the same gesture — type a value, get a pill — with
// no options to pick from and a comma as a second commit key. Numeric items
// commit numbers. `x-array-display: "stacked"` opts back into a control per item.
function isCompactArray(field: FieldControl): boolean {
  const choices = enumItemOptions(field).length > 0;
  if (field.arrayDisplay === "filter-pills" && choices) return true;
  return field.arrayDisplay !== "stacked" && (choices || !!scalarItemsType(field.itemSchema));
}

function CompactArray({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  const choices = enumItemOptions(field);
  const scalarType = scalarItemsType(field.itemSchema);
  if (field.arrayDisplay === "filter-pills" && choices.length > 0) {
    return <FilterPillArray field={field} fieldId={fieldId} readOnly={readOnly} size={size} />;
  }
  return (
    <TagsComboboxControl
      field={field}
      fieldId={fieldId}
      readOnly={readOnly}
      size={size}
      options={choices}
      {...(choices.length === 0 && scalarType
        ? { itemType: scalarType, separators: TAG_SEPARATORS }
        : {})}
    />
  );
}

function StackedArray({
  field,
  fieldId,
  ctx,
  readOnly,
}: {
  field: FieldControl;
  fieldId: string;
  ctx: RenderContext;
  readOnly: boolean;
}) {
  const items = Array.isArray(field.value) ? field.value : [];
  const { rows, rememberRows } = useArrayRows(field.value);
  const itemSchema = field.itemSchema ?? { type: "string" };
  const childCtx: RenderContext = { ...ctx, readOnly, depth: ctx.depth + 1 };

  function changeRows(next: typeof rows) {
    rememberRows(next);
    field.onChange(arrayValue(field, next.map((row) => row.item)));
  }

  return (
    <div
      id={fieldId}
      role="group"
      aria-label={field.label}
      className={cn(
        "flex flex-col",
        !ctx.presentation && "rounded-md border border-input p-2",
        fieldInnerGapClass[ctx.size],
      )}
    >
      {rows.map(({ item, key, memory }, i) => !itemMatchesFilter({ itemSchema, item, filter: ctx.fieldFilter }) ? null : (
        <div
          key={key}
          className="flex flex-wrap items-start gap-2"
        >
          {/* The item's row is a FieldWrapper (or a full-width ObjectSection),
              both of which are grid children of a FieldsGrid — inline mode's
              `grid-cols-subgrid` resolves to `none` without one, collapsing
              every item into a stacked column while the rest of the form stays
              aligned. Fixed at one column: an item is a single row, and any
              multi-column layout belongs to the item's own object body. */}
          <FieldsGrid
            layout={ctx.layout}
            size={ctx.size}
            columns={1}
            className="min-w-0 flex-1 basis-64"
          >
            {ctx.render.renderFieldRow(
              {
                key: `${field.key}[${i}]`,
                prop: itemSchema,
                required: false,
                value: item,
                onChange: (next) => changeRows(setIndex(rows, i, { item: next, key, memory })),
                instancePath: appendInstancePath(ctx.instancePath, i),
              },
              { ...childCtx, memory },
              { labelOverride: `Item ${i + 1}` },
            )}
          </FieldsGrid>
          {!readOnly && (
            <ItemActions
              label={`item ${i + 1}`}
              index={i}
              count={items.length}
              size={ctx.size}
              reveal={false}
              onMove={(to) => changeRows(moveItem(rows, i, to))}
              {...(canRemoveItem(field, items.length)
                ? { onRemove: () => changeRows(removeIndex(rows, i)) }
                : {})}
            />
          )}
        </div>
      ))}
      {!readOnly && canAddItem(field, items.length) && (
        <Button
          type="button"
          variant="outline"
          className={cn("self-start gap-1.5", inputSizeClass[ctx.size])}
          onClick={() => field.onChange([...items, seedFromSchema(itemSchema)])}
        >
          <Icon icon={UiAdd} className="text-sm" />
          Add item
        </Button>
      )}
    </div>
  );
}

// The choices an array of enum items offers, deduped by value. Prefers the
// resolved `options` (they carry the schema's labels, icons and tones) and falls
// back to the raw item `enum` for a field a pre-extension built by hand.
function enumItemOptions(field: FieldControl): FieldOption[] {
  const rawOptions =
    field.options ??
    (Array.isArray(field.itemSchema?.enum)
      ? field.itemSchema.enum.map((value) => ({
          value: String(value),
          label: String(value),
        }))
      : []);
  const seen = new Set<string>();
  return rawOptions.filter((option) => {
    if (seen.has(option.value)) return false;
    seen.add(option.value);
    return true;
  });
}

function FilterPillArray({
  field,
  fieldId,
  readOnly,
  size,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
}) {
  const options = enumItemOptions(field);
  const validValues = new Set(options.map((option) => option.value));
  const explicitValues = toStringArray(field.value).filter((value) =>
    validValues.has(value),
  );
  const implicitAll = explicitValues.length === 0;
  const selected = new Set(
    implicitAll ? options.map((option) => option.value) : explicitValues,
  );

  function commit(nextSelected: Set<string>) {
    const next = options
      .map((option) => option.value)
      .filter((value) => nextSelected.has(value));
    field.onChange(next.length === options.length ? [] : next);
  }

  function toggle(value: string) {
    if (readOnly) return;
    const next = new Set(selected);
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }
    commit(next);
  }

  return (
    <div
      id={fieldId}
      data-jsf-input
      role="group"
      aria-label={field.label}
      className={cn(
        "flex flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1 shadow-sm",
        controlMinHeightClass[size],
      )}
    >
      {options.map((option) => (
        <FilterPill
          key={option.value}
          label={option.label}
          mode={selected.has(option.value) ? "active" : "neutral"}
          title={
            implicitAll ? `${option.label} enabled by default` : option.label
          }
          {...(!readOnly ? { onClick: () => toggle(option.value) } : {})}
          className="max-w-full"
        />
      ))}
    </div>
  );
}
