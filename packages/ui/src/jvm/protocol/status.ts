import type { JvmPatch, JvmStatus } from "./types";

function record(context: string, value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${context}: expected an object, received ${JSON.stringify(value)}`);
  }
  return value as Record<string, unknown>;
}

/** One register row: checked for what the surfaces rely on, the agent's lease 0 dropped as "no lease". */
function patchRow(row: unknown, index: number): JvmPatch {
  const patch = record(`jvm.status: patches[${index}]`, row);
  if (typeof patch.class !== "string" || typeof patch.loader !== "string" || typeof patch.patched !== "boolean") {
    throw new Error(`jvm.status: expected patches[${index}] to have a class, a loader and a patched flag`);
  }
  if (patch.leaseExpiresAt !== undefined && patch.leaseExpiresAt !== null && typeof patch.leaseExpiresAt !== "number") {
    throw new Error(`jvm.status: expected patches[${index}].leaseExpiresAt to be a number`);
  }
  const { leaseExpiresAt, ...rest } = patch;
  return (leaseExpiresAt ? { ...rest, leaseExpiresAt } : rest) as unknown as JvmPatch;
}

/**
 * The patch register a status read carries, validated here and not in `status()`: a malformed row
 * fails the register, not the whole status that every mutation gate also reads.
 *
 * A status without `patches` from an agent that reports it is not instrumented has none to report,
 * so the register is empty and the JVM is not asked again (the agent's own register read would
 * attach the instrumentation as a side effect). An instrumented agent must carry them, and a status
 * that says nothing about instrumentation cannot tell an empty register from a missing one: both
 * are refused rather than shown as an empty register.
 */
export function patchesFromStatus(status: JvmStatus): JvmPatch[] {
  if (status.patches !== undefined) {
    if (!Array.isArray(status.patches)) throw new Error("jvm.status: expected patches to be an array");
    return status.patches.map(patchRow);
  }
  if (status.instrumentation === true) throw new Error("jvm.status reported instrumentation without its patches");
  if (status.instrumentation === false) return [];
  throw new Error("jvm.status does not report instrumentation, so the patch register cannot be read");
}
