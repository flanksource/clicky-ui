import { describe, expect, it } from "vitest";
import { patchesFromStatus } from "./status";
import type { JvmPatch, JvmStatus } from "./types";

const PATCH: JvmPatch = { class: "com.example.A", loader: "app", patched: true, digest: "d1" };
const malformed = (patches: unknown): JvmStatus => ({ allowMutation: true, instrumentation: true, patches: patches as JvmPatch[] });

describe("patchesFromStatus", () => {
  it("returns the register the status carries", () => {
    expect(patchesFromStatus({ allowMutation: true, instrumentation: true, patches: [{ ...PATCH, leaseExpiresAt: 1_800_000_000_000 }] })).toEqual([
      { ...PATCH, leaseExpiresAt: 1_800_000_000_000 },
    ]);
  });

  it("returns an empty register for instrumentation off, without a register to read", () => {
    expect(patchesFromStatus({ allowMutation: true, instrumentation: false })).toEqual([]);
  });

  it("refuses an instrumented status that omits the register, as the Go decoder does", () => {
    expect(() => patchesFromStatus({ allowMutation: true, instrumentation: true })).toThrow(
      "jvm.status reported instrumentation without its patches",
    );
  });

  it("refuses a status that does not say whether it is instrumented, rather than showing an empty register", () => {
    expect(() => patchesFromStatus({ allowMutation: true })).toThrow(
      "jvm.status does not report instrumentation, so the patch register cannot be read",
    );
  });

  it("reads a register carried without an instrumentation field", () => {
    expect(patchesFromStatus({ allowMutation: true, patches: [PATCH] })).toEqual([PATCH]);
  });

  it("drops the agent's leaseExpiresAt 0 so a patch nothing will undo has no lease", () => {
    const [unleased, leased] = patchesFromStatus(
      malformed([{ ...PATCH, leaseExpiresAt: 0 }, { ...PATCH, class: "com.example.B", leaseExpiresAt: 1_800_000_000_000 }]),
    );
    expect(unleased).not.toHaveProperty("leaseExpiresAt");
    expect(leased).toHaveProperty("leaseExpiresAt", 1_800_000_000_000);
  });

  it.each([
    ["patches that is not an array", {}, "jvm.status: expected patches to be an array"],
    ["a row that is not an object", [1], "jvm.status: patches[0]: expected an object, received 1"],
    ["a row without a class", [{ loader: "app", patched: true }], "jvm.status: expected patches[0] to have a class, a loader and a patched flag"],
    ["a row without a patched flag", [{ class: "A", loader: "app" }], "jvm.status: expected patches[0] to have a class, a loader and a patched flag"],
    ["a lease that is not a number", [{ ...PATCH, leaseExpiresAt: "soon" }], "jvm.status: expected patches[0].leaseExpiresAt to be a number"],
  ])("rejects a register with %s", (_name, patches, message) => {
    expect(() => patchesFromStatus(malformed(patches))).toThrow(message);
  });
});
