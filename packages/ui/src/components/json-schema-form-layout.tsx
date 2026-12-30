import { createContext, useContext, useId, useMemo, useState, type ReactNode } from "react";
import { SectionActionsContext } from "./json-schema-form-section-actions";
import { PropertiesContext } from "../data/properties-context";
import { cn } from "../lib/utils";
import { Icon, LabelIcon } from "../data/Icon";
import { UiChevronDown, UiChevronRight, UiQuestion } from "../icons";
import { HoverCard } from "../overlay/HoverCard";
import type {
  FieldControl,
  FormLayout,
  GridColumns,
  HelpDisplay,
} from "./json-schema-form-types";
import { DEFAULT_COLUMN_MIN_WIDTH } from "./json-schema-form-utils";
import { FormLayoutEnginesContext } from "./form-layout-context";
import { assertFormLayoutRegistered, isBuiltInFormLayout } from "./json-schema-form-extension-api";
import { FormHelp } from "./json-schema-form-help-links";
import { hasFormHelp } from "./json-schema-form-help-model";
import {
  controlMinHeightClass,
  fieldInnerGapClass,
  inlineRowGapClass,
  labelSizeClass,
  stackedRowGapClass,
  type FormSize,
} from "./json-schema-form-size";

// FieldsGrid is the container every group of field rows renders into — the
// top-level form and each nested object/map. In inline mode it owns the single
// 2-column track definition: `fit-content(labelMaxWidth)` for the label column,
// `minmax(0, valueMaxWidth)` for the value column. Every field row is a
// `subgrid` that inherits these tracks, so all labels share one column width and
// every value lines up — a real form grid, not per-row independent grids.
// (`fit-content()` is the only valid CSS for "size to content, clamped to a max"
// — `min(w, max-content)` is rejected by the browser, which silently drops the
// whole declaration and collapses every row to a stacked-looking column. The
// template is an inline style because Tailwind can't interpolate runtime widths.)
// Stacked mode is a plain single-column grid.
export interface FieldsGridProps {
  layout: FormLayout;
  size: FormSize;
  // Object-level `x-columns`: split a stacked object into N equal columns, or
  // "auto" to fit as many `columnMinWidth`-wide columns as the container allows.
  // Fields span one column unless they set `x-col-span`. Ignored in inline mode
  // (which owns its own 2-track label/value layout).
  columns?: GridColumns;
  // `x-columns: "auto"` only: the minmax() floor for one column, and an optional
  // cap on the whole grid so controls don't stretch edge to edge on a wide
  // screen. CSS lengths, applied inline — a runtime width can't be a Tailwind
  // arbitrary class, because the scanner never sees it.
  columnMinWidth?: string;
  columnsMaxWidth?: string;
  // Object-level `x-classes`: extra classes merged onto the grid container
  // (e.g. `gap-2`, padding). Applied last so a standard utility wins over the
  // defaults via tailwind-merge.
  className?: string;
  children: ReactNode;
}

const InlineSection = createContext(false);

export function FieldsGrid(props: FieldsGridProps) {
  const inheritTracks = useContext(InlineSection);
  const { layout, size, columns, columnMinWidth, columnsMaxWidth, className, children } = props;
  const propertiesParent = useContext(PropertiesContext);
  const engines = useContext(FormLayoutEnginesContext);
  // A layout mode that is not built in is a registered engine; it owns the grid.
  if (!isBuiltInFormLayout(layout.mode)) {
    assertFormLayoutRegistered(layout.mode, engines);
    const { Grid } = engines.get(layout.mode)!;
    return <Grid {...props} />;
  }
  if (layout.mode === "properties") {
    return (
      <div
        className={cn(
          "min-w-0 overflow-hidden rounded-md border border-border",
          propertiesParent &&
            "col-span-full grid grid-cols-subgrid rounded-none border-0",
          className,
        )}
      >
        {children}
      </div>
    );
  }
  if (layout.mode === "inline") {
    if (inheritTracks) {
      return (
        <div data-jsf-inline-grid className={cn("col-span-full grid min-w-0 grid-cols-subgrid", inlineRowGapClass[size], className)}>
          <InlineSection.Provider value={false}>{children}</InlineSection.Provider>
        </div>
      );
    }
    const labelTrack = layout.labelWidth ?? `fit-content(${layout.labelMaxWidth ?? "40ch"})`;
    const valueMaxWidth = layout.valueMaxWidth ?? "600px";
    return (
      <div
        data-jsf-inline-grid
        className={cn("grid min-w-0 @max-md/jsf:!grid-cols-1", inlineRowGapClass[size], className)}
        style={{
          gridTemplateColumns: `${labelTrack} minmax(0, ${valueMaxWidth})`,
        }}
      >
        {children}
      </div>
    );
  }
  if (columns === "auto") {
    return (
      <div
        className={cn("grid gap-x-4 @max-md/jsf:!grid-cols-1 @max-md/jsf:*:!col-span-full", stackedRowGapClass[size], className)}
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(${columnMinWidth ?? DEFAULT_COLUMN_MIN_WIDTH}, 1fr))`,
          ...(columnsMaxWidth ? { maxWidth: columnsMaxWidth } : {}),
        }}
      >
        {children}
      </div>
    );
  }
  if (columns && columns > 1) {
    return (
      <div
        className={cn("grid gap-x-3 @max-md/jsf:!grid-cols-1 @max-md/jsf:*:!col-span-full", stackedRowGapClass[size], className)}
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {children}
      </div>
    );
  }
  return (
    <div className={cn("grid", stackedRowGapClass[size], className)}>
      {children}
    </div>
  );
}

// FieldWrapper lays out a single label + value (+ helper/error). In inline mode
// it is a `subgrid` row spanning the parent FieldsGrid's two columns, so its
// label and value snap to the shared label/value tracks (helper/error sit under
// the value column). In stacked mode the label sits tight above its control as
// one unit, capped at valueMaxWidth so controls don't stretch edge to edge.
export function FieldWrapper({
  label,
  value,
  helper,
  error,
  errorElement,
  layout,
  size,
  maxWidth,
}: {
  label: ReactNode;
  value: ReactNode;
  helper?: ReactNode;
  error?: ReactNode;
  // A complete error element (a FieldError slot replacement), rendered as-is
  // instead of `error`'s <p>-wrapped text.
  errorElement?: ReactNode;
  layout: FormLayout;
  size: FormSize;
  // Overrides the stacked value-width cap. A field spanning the full row of a
  // multi-column grid passes "none", so it actually fills the row it was given
  // instead of stopping at the shared 600px cap.
  maxWidth?: string;
}) {
  if (layout.mode === "inline") {
    return (
      <div className="col-span-full grid min-w-0 grid-cols-subgrid items-start gap-x-3 gap-y-0.5 @max-md/jsf:[&>*]:col-span-full">
        <div
          className={cn(
            "flex min-w-0 items-center",
            controlMinHeightClass[size],
          )}
        >
          {label}
        </div>
        <div className="min-w-0">{value}</div>
        {helper && (
          <p className="col-start-2 text-xs text-muted-foreground">{helper}</p>
        )}
        {error && (
          <p className="col-start-2 text-xs text-destructive">{error}</p>
        )}
        {errorElement && <div className="col-start-2">{errorElement}</div>}
      </div>
    );
  }
  return (
    <div
      className="flex w-full flex-col gap-1"
      style={{ maxWidth: maxWidth ?? layout.valueMaxWidth ?? "600px" }}
    >
      {label}
      {value}
      {helper && <p className="text-xs text-muted-foreground">{helper}</p>}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {errorElement}
    </div>
  );
}

export function FieldLabel({
  field,
  fieldId,
  size,
  helpDisplay,
}: {
  field: FieldControl;
  fieldId: string;
  size: FormSize;
  // When "hover", the description rides on the label as a `?` instead of being
  // rendered as a paragraph under the control by FieldWrapper.
  helpDisplay?: HelpDisplay;
}) {
  return (
    <label
      data-jsf-label
      htmlFor={fieldId}
      className={cn(
        "flex min-w-0 items-center gap-2 font-medium",
        labelSizeClass[size],
        field.labelClassName,
      )}
    >
      <LabelIcon
        icon={field.labelIcon}
        className="shrink-0 text-[15px] text-muted-foreground"
      />
      <span
        className="truncate"
        title={field.label !== field.key ? field.key : undefined}
      >
        {field.label}
      </span>
      {field.required && <span className="shrink-0 text-destructive">*</span>}
      {field.badge && (
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {field.badge}
        </span>
      )}
      {helpDisplay === "hover" && hasFormHelp(field) && (
        <HelpHint label={field.label} helper={<FormHelp field={field} />} />
      )}
      {field.labelAction}
    </label>
  );
}

// HelpHint is the `?` affordance that replaces a permanent description
// paragraph. HoverCard opens on focus as well as hover, so the text stays
// reachable from the keyboard rather than being mouse-only.
export function HelpHint({ label, helper }: { label: string; helper: ReactNode }) {
  return (
    <HoverCard
      placement="top"
      trigger={
        <button
          type="button"
          aria-label={`About ${label}`}
          className="shrink-0 cursor-help text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Icon icon={UiQuestion} className="text-sm" />
        </button>
      }
      cardClassName="max-w-xs whitespace-normal text-left text-xs font-normal text-foreground"
    >
      {helper}
    </HoverCard>
  );
}

// SectionHeading is the content of a section's header row: the label with its
// icon, required marker, badge and hover help. It is the label node buildField
// hands to post extensions for a field that renders as a section; a section
// with an empty title has no heading at all (see ObjectSection).
export function SectionHeading({
  field,
  label = field.label,
  size,
  helpDisplay,
}: {
  field: FieldControl;
  label?: string;
  size: FormSize;
  helpDisplay?: HelpDisplay;
}) {
  const { required, badge, labelIcon } = field;
  return (
    <span data-jsf-label className={cn("flex min-w-0 items-center gap-2", labelSizeClass[size])}>
      <LabelIcon
        icon={labelIcon}
        className="shrink-0 text-[15px] text-muted-foreground"
      />
      <span className="min-w-0 truncate">{label}</span>
      {required && <span className="shrink-0 text-destructive">*</span>}
      {badge && (
        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {badge}
        </span>
      )}
      {helpDisplay === "hover" && hasFormHelp(field) && <HelpHint label={label} helper={<FormHelp field={field} />} />}
      {field.labelAction}
    </span>
  );
}

// ObjectSection renders a nested object as a labelled section: a header row
// (the field label + required/badge) above its fields, which fill the full
// width below. It replaces the inline label + bordered box so nested objects
// read as flat, headed groups rather than indented sub-forms. `col-span-full`
// makes it span both tracks of an inline FieldsGrid (full width, not crammed
// into the value column); in a stacked single-column grid it is a no-op.
//
// A field whose schema gives it an EMPTY title renders with no header at all:
// the host already titled it (a collapsible section of its own, a dialog), and
// a headed section inside that one would say the same word twice. A missing
// title is not this — it falls back to the humanised key, as every other
// control does — so only an explicit `"title": ""` opts out.
//
// The header row is a separate SectionHeading node (null for no header), so
// the post extensions that decorate every other field's label decorate a
// section's header too.
export function ObjectSection({
  inline = false,
  heading,
  actions,
  actionsOwner,
  size,
  helper,
  helpDisplay,
  collapseLabel,
  reveal = false,
  children,
}: {
  inline?: boolean;
  heading: ReactNode;
  /** Right-aligned header-row actions, e.g. a nullable section's clear. */
  actions?: ReactNode;
  /** The instance path of the field this section heads; its control may portal actions into the header row (see SectionActionsContext). */
  actionsOwner?: string;
  size: FormSize;
  helper?: ReactNode;
  helpDisplay?: HelpDisplay;
  collapseLabel?: string;
  reveal?: boolean;
  children: ReactNode;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const bodyId = useId();
  const collapsible = Boolean(collapseLabel) && heading != null;
  const open = !collapsed || reveal;
  const actionsContext = useMemo(
    () => actionsOwner !== undefined && slot ? { owner: actionsOwner, element: slot } : null,
    [actionsOwner, slot],
  );
  // Always provided (null without a slot), so the body keeps its identity when the slot mounts and a nested
  // section's body never sees an outer section's slot.
  const body = (
    <SectionActionsContext.Provider value={actionsContext}>
      <InlineSection.Provider value={inline}>{children}</InlineSection.Provider>
    </SectionActionsContext.Provider>
  );
  return (
    <div
      data-jsf-inline-section={inline || undefined}
      className={cn(
        "col-span-full min-w-0 max-w-full",
        inline ? "grid grid-cols-subgrid [&>*]:col-span-full" : "flex flex-col",
        fieldInnerGapClass[size],
      )}
    >
      {heading != null && (
        // The header row owns the rule and weight, so whatever a post
        // extension puts beside the heading sits inline in the same row.
        <div
          data-jsf-section-heading
          className={cn(
            "flex min-w-0 items-center gap-2 border-b border-border pb-1 font-semibold",
            labelSizeClass[size],
          )}
        >
          {collapseLabel && (
            <SectionCollapseToggle
              label={collapseLabel}
              open={open}
              bodyId={bodyId}
              disabled={reveal}
              onToggle={() => setCollapsed((current) => !current)}
            />
          )}
          {heading}
          {(actions != null || actionsOwner !== undefined) && (
            <span className="ml-auto flex shrink-0 items-center gap-1 font-normal">
              {actions}
              {actionsOwner !== undefined && <span ref={setSlot} data-jsf-section-actions className="flex items-center empty:hidden" />}
            </span>
          )}
        </div>
      )}
      {helper && helpDisplay !== "hover" && (
        <p className="min-w-0 break-words text-xs text-muted-foreground">
          {helper}
        </p>
      )}
      {collapsible ? <div id={bodyId} className={open ? "contents" : "hidden"} hidden={!open}>{body}</div> : body}
    </div>
  );
}

function SectionCollapseToggle({
  label,
  open,
  bodyId,
  disabled,
  onToggle,
}: {
  label: string;
  open: boolean;
  bodyId: string;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${open ? "Collapse" : "Expand"} ${label}`}
      aria-expanded={open}
      aria-controls={bodyId}
      disabled={disabled}
      className="rounded p-0.5 text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      onClick={onToggle}
    >
      <Icon icon={open ? UiChevronDown : UiChevronRight} className="size-3.5" />
    </button>
  );
}
