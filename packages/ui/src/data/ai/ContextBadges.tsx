import { useState } from "react";
import { cn } from "../../lib/utils";
import { Icon } from "../Icon";
import { Markdown } from "../Markdown";
import { Modal } from "../../overlay/Modal";
import { UiClose, UiEye } from "../../icons";
import type { ChatContextItem, ContextTone, ContextTypeConfig, ContextTypeStyle } from "./context";

// Tones read the --clicky-* semantic ramps, which flip in dark mode, so a toned
// badge needs no `dark:` variants and follows a host that re-themes the ramps.
const TONE_CLASS: Record<ContextTone, string> = {
  info: "border-[var(--clicky-info-200)] bg-[var(--clicky-info-50)] text-[var(--clicky-info-700)]",
  success: "border-[var(--clicky-success-200)] bg-[var(--clicky-success-50)] text-[var(--clicky-success-700)]",
  warning: "border-[var(--clicky-warning-200)] bg-[var(--clicky-warning-50)] text-[var(--clicky-warning-700)]",
  danger: "border-[var(--clicky-error-200)] bg-[var(--clicky-error-50)] text-[var(--clicky-error-700)]",
  neutral: "text-muted-foreground bg-muted",
};

const DEFAULT_STYLE: ContextTypeStyle = { tone: "neutral" };

function styleFor(type: string, config?: ContextTypeConfig): ContextTypeStyle {
  return config?.[type] ?? DEFAULT_STYLE;
}

function detail(item: ChatContextItem): string {
  const fields = item.fields;
  if (!fields) return "";
  return Object.entries(fields)
    .filter(([, v]) => v != null && v !== "")
    .map(([, v]) => v)
    .join(" ");
}

export type ContextBadgesProps = {
  items: ChatContextItem[];
  /** Removes the badge with the given id. When omitted the badges are read-only. */
  onRemove?: (id: string) => void;
  /** Maps each item `type` to an icon/colour; falls back to a neutral style. */
  typeConfig?: ContextTypeConfig;
  className?: string;
};

/** A wrapping row of context chips. Interactive (each removable) when `onRemove`
 *  is supplied, otherwise static. The financial type→colour map lives entirely
 *  in the caller-supplied `typeConfig`, so this is domain-agnostic. */
export function ContextBadges({ items, onRemove, typeConfig, className }: ContextBadgesProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  if (items.length === 0) return null;
  const readonly = !onRemove;
  const expanded = items.find((item) => item.id === expandedId) ?? null;
  return (
    <>
    <div
      className={cn(
        readonly ? "flex flex-wrap gap-1" : "flex flex-wrap gap-1.5 px-2 py-1.5",
        className,
      )}
    >
      {items.map((item) => {
        const style = styleFor(item.type, typeConfig);
        const href = style.href?.(item);
        const d = detail(item);
        return (
          <span
            key={item.id}
            data-testid={`context-badge-${item.type}`}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border",
              readonly ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-xs",
              style.tone && TONE_CLASS[style.tone],
              style.className,
            )}
          >
            {style.icon && (
              <Icon
                {...(typeof style.icon === "string" ? { name: style.icon } : { icon: style.icon })}
                className="size-3.5 shrink-0"
              />
            )}
            {href ? (
              <a href={href} className="font-medium truncate max-w-[180px] underline underline-offset-2">
                {item.label}
              </a>
            ) : (
              <span className="font-medium truncate max-w-[180px]">{item.label}</span>
            )}
            {d && <span className="opacity-70 truncate max-w-[100px]">{d}</span>}
            {item.preview && (
              <button
                type="button"
                data-testid="context-badge-expand"
                aria-label={`Expand ${item.label}`}
                onClick={() => setExpandedId(item.id)}
                className="ml-0.5 opacity-60 hover:opacity-100"
              >
                <Icon icon={UiEye} className="size-3" />
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                data-testid="context-badge-remove"
                aria-label={`Remove ${item.label}`}
                onClick={() => onRemove(item.id)}
                className="ml-0.5 opacity-60 hover:opacity-100"
              >
                <Icon icon={UiClose} className="size-3" />
              </button>
            )}
          </span>
        );
      })}
    </div>
    <Modal
      open={!!expanded}
      onClose={() => setExpandedId(null)}
      title={expanded?.label}
      {...(expanded && detail(expanded) ? { subtitle: detail(expanded) } : {})}
      size="xl"
    >
      {expanded?.preview ? <Markdown text={expanded.preview} /> : null}
    </Modal>
    </>
  );
}

/** Convenience alias for static context chips (no remove control). */
export function ContextBadgesReadonly(props: Omit<ContextBadgesProps, "onRemove">) {
  return <ContextBadges {...props} />;
}
