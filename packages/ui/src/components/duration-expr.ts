export type DurationUnit = "ns" | "us" | "ms" | "s" | "m" | "h";

export type DurationAmount = { amount: string; unit: DurationUnit };

export type DurationBounds = {
  min?: DurationAmount & { operator: ">" | ">=" };
  max?: DurationAmount & { operator: "<" | "<=" };
};

const UNIT_MS: Record<DurationUnit, number> = { ns: 1e-6, us: 1e-3, ms: 1, s: 1e3, m: 6e4, h: 36e5 };

export const durationMs = ({ amount, unit }: DurationAmount) => Number(amount) * UNIT_MS[unit];

export const formatDurationAmount = ({ amount, unit }: DurationAmount) => `${amount}${unit}`;

/** Reads `100ms`, `1m30s` (as `90s`) or a bare `100` in `bareUnit`; undefined when it is no duration. */
export function parseDuration(text: string, bareUnit: DurationUnit = "ms"): DurationAmount | undefined {
  const compact = text.replace(/\s+/g, "").replace(/[µμ]/g, "u");
  const numeric = /^\d+(?:\.\d+)?$/;
  if (numeric.test(compact)) return { amount: compact, unit: bareUnit };
  const tokens = compact.split(/(ns|us|ms|s|m|h)/);
  if (tokens.pop() !== "") return undefined;
  const parts: DurationAmount[] = [];
  for (let i = 0; i < tokens.length; i += 2) {
    const amount = tokens[i]!;
    if (!numeric.test(amount)) return undefined;
    parts.push({ amount, unit: tokens[i + 1] as DurationUnit });
  }
  if (parts.length <= 1) return parts[0];
  const unit = parts.reduce((least, part) => (UNIT_MS[part.unit] < UNIT_MS[least] ? part.unit : least), parts[0]!.unit);
  const total = parts.reduce((sum, part) => sum + durationMs(part), 0);
  return { amount: String(Number((total / UNIT_MS[unit]).toFixed(6))), unit };
}

/** Reads `>=100ms,<5s`: either bound, or both; undefined when it cannot be read or nothing can satisfy it. */
export function parseDurationExpr(text: string, bareUnit?: DurationUnit): DurationBounds | undefined {
  const bounds: DurationBounds = {};
  for (const clause of text.split(",").map((part) => part.trim()).filter(Boolean)) {
    const [, operator, operand] = /^(>=|<=|>|<)(.+)$/.exec(clause) ?? [];
    const amount = operand === undefined ? undefined : parseDuration(operand, bareUnit);
    if (!operator || !amount) return undefined;
    if (operator === ">" || operator === ">=") {
      if (bounds.min) return undefined;
      bounds.min = { ...amount, operator };
    } else {
      if (bounds.max) return undefined;
      bounds.max = { ...amount, operator: operator as "<" | "<=" };
    }
  }
  if (bounds.min && bounds.max && durationMs(bounds.min) > durationMs(bounds.max)) return undefined;
  return bounds;
}

export function formatDurationExpr({ min, max }: DurationBounds): string {
  return [min, max].flatMap((edge) => (edge ? [`${edge.operator}${formatDurationAmount(edge)}`] : [])).join(",");
}
