import { isValidElement, type CSSProperties, type HTMLAttributes, type ReactElement } from "react";
import { cn } from "../lib/utils";
import { badgeVariants } from "./badge-variants";
import { CodeLine } from "./CodeLine";
import type { StaticIconComponent } from "./Icon";
import { InlineGlyph } from "./InlineGlyph";

const COLORS = new Map([
  ["neutral", "text-foreground"],
  ["primary", "text-primary"],
  ["blue", "text-blue-700 [[data-theme=dark]_&]:text-blue-300"],
  ["cyan", "text-cyan-700 [[data-theme=dark]_&]:text-cyan-300"],
  ["indigo", "text-indigo-700 [[data-theme=dark]_&]:text-indigo-300"],
  ["sky", "text-sky-700 [[data-theme=dark]_&]:text-sky-300"],
  ["slate", "text-slate-700 [[data-theme=dark]_&]:text-slate-300"],
  ["violet", "text-violet-700 [[data-theme=dark]_&]:text-violet-300"],
]);

export type SymbolBadgeStyle = "badge" | "badge-outline" | "inline";

export type SymbolBadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "style" | "color" | "children"> & {
  /** Filled badge, colored outline, or an unframed inline symbol. */
  style?: SymbolBadgeStyle;
  /** Named palette hue or CSS color, including CSS custom properties. */
  color?: string;
  /** Imported icon component placed before the symbol. */
  icon?: StaticIconComponent;
  /** Additional glyph classes, including adjustments for fixed-color SVGs. */
  iconClassName?: string;
} & (
  | { /** Literal, nonempty, single-line symbol or expression. */ children: string; language?: string }
  | { /** Content already formatted by the caller, such as MathML. */ children: ReactElement; language?: never }
);

function assertSingleLineSymbol(children: SymbolBadgeProps["children"]) {
  const invalid = typeof children === "string" ? !children.trim() || /[\r\n]/.test(children) : !isValidElement(children);
  if (invalid) {
    throw new Error("SymbolBadge requires a nonempty, single-line symbol; use CodeBlock for multiline source.");
  }
}

function symbolClassName({
  style,
  hasIcon,
  colorClass,
  className,
}: {
  style: SymbolBadgeStyle;
  hasIcon: boolean;
  colorClass: string | undefined;
  className: string | undefined;
}) {
  return cn(
    badgeVariants({ variant: "outline", size: "md" }),
    "max-w-full items-baseline gap-1.5 rounded-md align-baseline text-[12px] leading-4",
    style === "badge" && "border-transparent",
    style === "badge-outline" && "border-current",
    style !== "inline" && hasIcon && "pl-1",
    style === "inline" && "rounded-none border-0 p-0",
    colorClass,
    className,
  );
}

function symbolStyle(style: SymbolBadgeStyle, color: string, colorClass: string | undefined): CSSProperties {
  const named = colorClass !== undefined;
  return {
    ...(named ? {} : { color }),
    ...(style === "badge" ? { backgroundColor: `color-mix(in srgb, ${named ? "currentColor" : color} 16%, transparent)` } : {}),
  };
}

function SymbolContent({ children, language }: { children: SymbolBadgeProps["children"]; language: string | undefined }) {
  if (typeof children !== "string") return <span className="min-w-0 whitespace-normal">{children}</span>;
  return <CodeLine code={children} {...(language !== undefined ? { language } : {})} className="min-w-0 truncate" />;
}

export function SymbolBadge({
  style = "badge",
  color = "indigo",
  icon,
  iconClassName,
  language,
  children,
  className,
  title,
  ...props
}: SymbolBadgeProps) {
  assertSingleLineSymbol(children);
  const colorClass = COLORS.get(color);
  return (
    <span
      {...props}
      data-symbol-style={style}
      title={title ?? (typeof children === "string" ? children : undefined)}
      className={symbolClassName({ style, hasIcon: icon !== undefined, colorClass, className })}
      style={symbolStyle(style, color, colorClass)}
    >
      {icon !== undefined && <InlineGlyph data-symbol-icon icon={icon} {...(iconClassName !== undefined ? { className: iconClassName } : {})} />}
      <SymbolContent language={language}>{children}</SymbolContent>
    </span>
  );
}
