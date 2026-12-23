import type { ReactNode } from "react";
import { cn } from "../lib/utils";

export type PathTextProps = {
  path: string;
  className?: string;
  /** Styled rendering of the same path; defaults to the path itself. */
  children?: ReactNode;
};

/**
 * A one-line path that loses its start, not its file name, when space runs out.
 * The ellipsis falls at the end of the line direction, so the box is
 * right-to-left and the path inside it is isolated as left-to-right.
 */
export function PathText({ path, className, children }: PathTextProps) {
  return (
    <span dir="rtl" title={path} className={cn("block min-w-0 truncate text-left", className)}>
      <bdi dir="ltr">{children ?? path}</bdi>
    </span>
  );
}
