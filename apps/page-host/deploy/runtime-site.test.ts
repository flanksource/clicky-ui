import { describe, expect, it } from "vitest";
import { deployedProfile, runtimeHeaders } from "./runtime-site";

const site = { runtimeOrigin: "https://runtime.example.workers.dev", embedders: ["https://playground.example.workers.dev"] };

describe("the deployed page runtime", () => {
  it("serves published libraries to the named embedders only", () => {
    expect(deployedProfile(site)).toMatchObject({
      runtimeDomain: "runtime.example.workers.dev",
      embedders: site.embedders,
      packageOrigin: "https://unpkg.com",
      registry: "https://registry.npmjs.org",
      policy: { dependencies: "strict", allow: [] },
      links: "deny",
    });
  });

  it.each([
    ["no embedder", { embedders: [] }],
    ["an embedder with a path", { embedders: ["https://playground.example.workers.dev/"] }],
    ["a wildcard embedder", { embedders: ["https://*"] }],
    ["an http embedder", { embedders: ["http://localhost:5810"] }],
    ["an embedder on the runtime's origin", { embedders: [site.runtimeOrigin] }],
    ["an http runtime", { runtimeOrigin: "http://runtime.example.workers.dev" }],
  ])("refuses %s", (_name, change) => {
    expect(() => deployedProfile({ ...site, ...change })).toThrow();
  });

  it("lets only the embedders frame it and limits the worker to frames", () => {
    const headers = runtimeHeaders(site);
    expect(headers).toContain("Content-Security-Policy: frame-ancestors https://playground.example.workers.dev\n");
    expect(headers).toContain("/sw.js\n  Service-Worker-Allowed: /frame/\n");
  });
});
