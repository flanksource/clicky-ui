import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/utils";

/** Which edges of a box fuse onto a neighbour stacked against them. */
export type BoxNodeJoin = "top" | "bottom" | "both";

export interface BoxNodeProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  title: ReactNode;
  /** A second, muted mono line under the title, e.g. a truncated API path. */
  subtitle?: ReactNode;
  /** Leads the title: a product logo or a kind icon, sized by the caller. */
  icon?: ReactNode;
  /** Dashed border, e.g. for a dead-letter queue or another standby box. */
  dashed?: boolean;
  /**
   * Fuses the box onto a neighbour stacked against that edge. A joined bottom edge drops its border and corners; a
   * joined top edge drops its border and corners and draws a dashed divider inside the side borders, so the accent
   * stripe runs unbroken down a stack of joined boxes and the divider stops at it.
   */
  join?: BoxNodeJoin;
}

const JOIN_TOP = "rounded-t-none border-t-0 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:border-t before:border-dashed before:border-border";
const JOIN_BOTTOM = "rounded-b-none border-b-0";
const JOIN_CLASS: Record<BoxNodeJoin, string> = { top: JOIN_TOP, bottom: JOIN_BOTTOM, both: `${JOIN_TOP} ${JOIN_BOTTOM}` };

/**
 * A diagram box: an icon and title (with an optional subtitle) over a body under a hairline, with a 6px left stripe.
 * Boxes size to their content; pass `id` for arrow libraries that attach to elements by id.
 *
 * Style it with plain classes: `className="border-l-orange-600"` colours the stripe (it takes the border colour
 * otherwise) and `className="text-orange-600"` on the `icon` colours the icon. Colours that are only known at runtime
 * go through the standard `style` prop, e.g. `style={{ borderLeftColor }}`.
 */
export function BoxNode({ title, subtitle, icon, dashed = false, join, className, children, ...rest }: BoxNodeProps) {
  return (
    <div
      {...rest}
      className={cn(
        "relative flex flex-col justify-center rounded-md border border-l-[6px] border-border bg-background text-[11px] text-foreground",
        dashed && "border-dashed",
        join && JOIN_CLASS[join],
        className,
      )}
      data-box-node=""
      data-join={join}
    >
      <div className={cn("flex items-center gap-2 px-2 pt-2 font-semibold", children == null && "pb-2")}>
        {icon}
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-[10px]">{title}</span>
          {subtitle != null && <span className="truncate font-mono text-[8px] font-normal text-muted-foreground">{subtitle}</span>}
        </span>
      </div>
      {children != null && <div className="mx-2 mb-2 mt-1 flex flex-col gap-1 border-t border-border/50 pt-1">{children}</div>}
    </div>
  );
}
