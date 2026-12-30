import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { Icon, type StaticIconComponent } from "../data/Icon";
import { UiCheck, UiFunctionSquare } from "../icons";
import { DropdownMenu, type DropdownMenuItem } from "../overlay/DropdownMenu";
import { InputField } from "./InputField";

const GROW: CSSProperties & { fieldSizing: "content" } = { fieldSizing: "content", maxHeight: "18rem" };

export interface ValueSourceOption extends Pick<DropdownMenuItem, "disabled" | "title"> {
  id: string;
  label: string;
  icon?: StaticIconComponent;
  /** Choices of its own, in a submenu. */
  options?: ValueSourceOption[];
}

export interface ValueSourceButtonProps {
  /** The field's label. */
  label: string;
  value: string;
  options: ValueSourceOption[];
  onPick: (id: string) => void;
  disabled?: boolean;
  /** Takes the focus when it appears: the switch that drew it removed the button that had it. */
  takeFocus?: () => boolean;
}

/**
 * The icon saying how a field's value is given; the option with the id
 * "plain" writes it as it is. With two ways it switches between them; with more it opens a menu.
 */
export function ValueSourceButton({ label, value, options, onPick, disabled = false, takeFocus }: ValueSourceButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (takeFocus?.()) ref.current?.focus();
  });
  const current = options.find((option) => option.id === value) ?? options.find((option) => option.options?.some((nested) => nested.id === value));
  const plain = value === "plain";
  const other = options.length === 2 && !options.some((option) => option.options) ? options.find((option) => option.id !== value) : undefined;
  const name = other ? `Use ${other.id === "plain" ? "a plain value" : other.label} for ${label}` : `How ${label} is given: ${current?.label ?? ""}`;
  const button = (
    <button ref={ref} type="button" aria-label={name} title={name} disabled={disabled || other?.disabled}
      {...(other ? { onClick: (event) => { event.preventDefault(); event.stopPropagation(); onPick(other.id); } } : {})}
      className={cn(
        "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none",
        plain ? "text-muted-foreground/70 hover:text-foreground" : "bg-primary/10 text-primary",
      )}>
      <Icon icon={plain ? UiFunctionSquare : current?.icon ?? UiFunctionSquare} />
    </button>
  );
  if (other) return button;
  const items = (list: ValueSourceOption[]): DropdownMenuItem[] => list.map(({ id, label: text, icon, options: nested, ...rest }) => ({
    ...rest,
    label: text,
    ...(id === value ? { icon: UiCheck } : icon ? { icon } : {}),
    onSelect: () => onPick(id),
    ...(nested ? { children: items(nested) } : {}),
  }));
  return <DropdownMenu align="left" trigger={button} items={items(options)} menuLabel={`How ${label} is given`} />;
}

export interface ExpressionInputProps {
  id?: string;
  "aria-label"?: string;
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
  invalid?: boolean;
  placeholder?: string;
  className?: string;
  /** The icon at its start; the plain function mark when it cannot be switched. */
  prefix?: ReactNode;
  suffix?: ReactNode;
}

/** An expression, growing with its lines. */
export function ExpressionInput({ value, onChange, readOnly = false, prefix, suffix, className, ...rest }: ExpressionInputProps) {
  const rows = Math.min(12, value.split("\n").length);
  return (
    <InputField as="textarea" {...rest} value={value} onChange={onChange} disabled={readOnly} rows={rows} spellCheck={false}
      data-jsf-input style={GROW} className={cn("min-w-0", rows === 1 && "items-center", className)} inputClassName="resize-none font-mono leading-5"
      prefix={prefix ?? <ExpressionMark />} suffix={suffix} />
  );
}

/** An expression where it is only shown. */
export function ExpressionText({ id, value, icon }: { id?: string | undefined; value: string; icon?: ReactNode }) {
  return (
    <span id={id} data-jsf-readonly className="flex min-h-control-h min-w-0 items-center gap-2">
      {icon ?? <ExpressionMark />}
      <code className="min-w-0 whitespace-pre-wrap break-words font-mono text-sm leading-5">{value || "—"}</code>
    </span>
  );
}

const ExpressionMark = () => (
  <span aria-hidden="true" className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/10 text-sm text-primary"><Icon icon={UiFunctionSquare} /></span>
);
