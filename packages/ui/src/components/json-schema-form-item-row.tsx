import { cn } from "../lib/utils";
import { Icon, LabelIcon, type LabelIconSpec } from "../data/Icon";
import { UiAsterisk, UiWarningCircle } from "../icons";
import { TONE_GLYPH_CLASS } from "./json-schema-form-tone";
import type { ArrayItemSummary } from "./json-schema-form-types";

// The parts an array item's identifying row is made of, shared by every
// object-array display. They read only from ArrayItemSummary — the derived,
// render-ready description of one item — so a display never learns what the
// item is, and `x-item` stays the single place a consumer says how to
// summarize one.

export function ItemGlyph({ glyph }: { glyph?: ArrayItemSummary["glyph"] }) {
  if (!glyph) return null;
  return (
    <span
      title={glyph.label}
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-md ring-1 ring-inset",
        TONE_GLYPH_CLASS[glyph.tone],
      )}
    >
      {glyph.icon != null && <LabelIcon icon={glyph.icon} className="text-[13px]" />}
    </span>
  );
}

// ItemIcon leads a row with the array's itemIcon: what kind of thing the item
// is, drawn as the consumer styled it.
export function ItemIcon({ icon }: { icon?: LabelIconSpec | undefined }) {
  if (icon == null) return null;
  return <LabelIcon icon={icon} className="shrink-0 text-[15px] text-muted-foreground" />;
}

// `compact` drops the badge to a single text line, for a compact accordion row.
export function ItemBadge({ badge, compact = false }: { badge?: ArrayItemSummary["badge"]; compact?: boolean }) {
  if (!badge) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border border-border text-muted-foreground",
        compact ? "px-1.5 text-[10px] leading-4" : "px-2 py-0.5 text-[11px]",
      )}
    >
      {badge.icon != null && <LabelIcon icon={badge.icon} className={compact ? "text-[11px]" : "text-[13px]"} />}
      {badge.label}
    </span>
  );
}

export function ItemBadges({ badges, compact = false }: { badges: string[] | undefined; compact?: boolean }) {
  return <>{badges?.map((label) => <ItemBadge key={label} badge={{ label }} compact={compact} />)}</>;
}

// A collapsed row hides the controls that would carry a validation message, so
// it says how many errors are inside it instead — an error the reader cannot
// see is an error they cannot fix.
export function ItemErrorMark({ count }: { count: number }) {
  if (count <= 0) return null;
  const label = count === 1 ? "1 error" : `${count} errors`;
  return (
    <span
      title={label}
      className="inline-flex shrink-0 items-center gap-1 text-xs text-destructive"
    >
      <Icon icon={UiWarningCircle} className="text-sm" />
      {label}
    </span>
  );
}

export function RequiredMark() {
  return (
    <span title="Required" className="inline-flex shrink-0 items-center text-destructive">
      <Icon icon={UiAsterisk} className="text-[11px]" />
    </span>
  );
}

