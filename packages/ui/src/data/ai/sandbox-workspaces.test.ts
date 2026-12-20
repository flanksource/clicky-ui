import { describe, expect, it } from "vitest";
import { workspacesFromSandboxCatalog } from "./sandbox-workspaces";

describe("workspacesFromSandboxCatalog", () => {
  it("offers each substrate backend with the modes its adapter serves", () => {
    expect(
      workspacesFromSandboxCatalog({
        kinds: [
          { kind: "docker", backends: [{ name: "local-docker" }] },
          {
            kind: "substrate",
            modes: ["agent", "cli"],
            backends: [{ name: "beta" }, { name: "prod" }],
          },
        ],
        invalid: [{ name: "broken", kind: "substrate", error: "no adapter" }],
      }),
    ).toEqual([
      { name: "beta", modes: ["agent", "cli"] },
      { name: "prod", modes: ["agent", "cli"] },
    ]);
  });

  it("offers none without a catalog", () => {
    expect(workspacesFromSandboxCatalog(undefined)).toEqual([]);
  });
});
