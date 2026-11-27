import { formatUnit } from "../lib/format";

export const NO_DATA_LABEL = "no data";

/** A series value as shown in the legend, header readout and tooltip: a magnitude with its unit, or "no data" for a gap. */
export function formatReading(value: number | null, unit: string | undefined): string {
  return value === null ? NO_DATA_LABEL : formatUnit(Math.abs(value), unit);
}
