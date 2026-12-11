import type { HTMLAttributes } from "react";
import { cn } from "../lib/utils";
import { Icon, type StaticIconComponent } from "./Icon";

export type InlineGlyphProps = Omit<HTMLAttributes<HTMLSpanElement>, "className" | "style"> & {
  /** Iconify name or imported icon component. */
  icon: string | StaticIconComponent;
  /** Glyph width and height, as a CSS length. */
  size?: string;
  className?: string;
};

// A glyph beside a label in a baseline-aligned flex row. The slot has no height and sits on the
// text baseline, so the label keeps its baseline, the line never grows, and the glyph centres on
// the cap height of the font around it rather than on the line box (which includes the descender).
export function InlineGlyph({ icon, size = "1.25em", className, ...props }: InlineGlyphProps) {
  return (
    <span {...props} data-inline-glyph aria-hidden="true" className="relative h-0 shrink-0 self-baseline" style={{ width: size }}>
      <span className="absolute left-0 flex" style={{ bottom: `calc((1cap - ${size}) / 2)` }}>
        <Icon {...(typeof icon === "string" ? { name: icon } : { icon })} width={size} className={cn("shrink-0", className)} />
      </span>
    </span>
  );
}
