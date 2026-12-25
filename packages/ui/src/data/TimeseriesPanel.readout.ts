import { resolveCssColor } from "../lib/color";
import { formatUnit } from "../lib/format";
import type { TimeseriesReferenceLine } from "./TimeseriesPanel.model";

export const NO_DATA_LABEL = "no data";

const REFERENCE_LINE_COLOR = "var(--muted-foreground, #64748b)";

/** A reference line's color in the chart and the legend. */
export function referenceColor(ref: TimeseriesReferenceLine): string {
  return resolveCssColor(ref.color ?? REFERENCE_LINE_COLOR);
}

/** A series value as shown in the legend, header readout and tooltip: a magnitude with its unit, or "no data" for a gap. */
export function formatReading(value: number | null, unit: string | undefined): string {
  return value === null ? NO_DATA_LABEL : formatUnit(Math.abs(value), unit);
}
