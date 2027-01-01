import { validateProfile } from "../../../packages/page-runtime/src/sw/profile.ts";
import type { RuntimeProfile } from "../../../packages/page-runtime/src/schema.ts";

/** What the frame, its worker and exports load. Source maps and the publication build's files stay out. */
export const RUNTIME_FILES = ["bootstrap.html", "sw.js", "boot.js", "page-agent.js", "export-compiler.js", "devtools-hook.js", "editing.js"];

export type RuntimeSite = { runtimeOrigin: string; embedders: string[] };

function httpsOrigin(value: string, name: string): URL {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (url?.protocol !== "https:" || url.origin !== value || !/^[a-z0-9.-]+$/.test(url.hostname)) throw new Error(`${name}: expected an exact https origin, got ${JSON.stringify(value)}`);
  return url;
}

/** The deployed runtime's profile. It is public, so it must never hold a credential. */
export function deployedProfile({ runtimeOrigin, embedders }: RuntimeSite): RuntimeProfile {
  const runtime = httpsOrigin(runtimeOrigin, "runtime origin");
  if (!embedders.length) throw new Error("embedders: name at least one origin that may show pages");
  for (const embedder of embedders) {
    if (httpsOrigin(embedder, "embedder").origin === runtime.origin) throw new Error(`embedder: ${embedder} must not be the runtime's own origin`);
  }
  return validateProfile({
    runtimeDomain: runtime.host,
    embedders,
    packageOrigin: "https://unpkg.com",
    registry: "https://registry.npmjs.org",
    managed: { "@flanksource/clicky-ui": "^0.3", "@flanksource/facet": "^0.1" },
    policy: { dependencies: "strict", allow: [] },
    minReleaseAgeDays: 7,
    network: { allow: ["https://fonts.googleapis.com/*", "https://fonts.gstatic.com/*"] },
    csp: { add: { "style-src": ["https://fonts.googleapis.com"], "font-src": ["https://fonts.gstatic.com", "data:"] } },
    links: "deny",
    sources: ["host", "opfs", "folder", "url", "hash"],
    readinessTimeoutMs: 30000,
  });
}

/** Cloudflare's _headers file for the runtime origin. */
export function runtimeHeaders({ embedders }: RuntimeSite): string {
  return `/*
  Cache-Control: no-cache
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: frame-ancestors ${embedders.join(" ")}

/sw.js
  Service-Worker-Allowed: /frame/

/profile.json
  ! Cache-Control
  Cache-Control: no-store
  Access-Control-Allow-Origin: *
`;
}

/** Every frame document is the bootstrap page until its worker takes over. */
export const RUNTIME_REDIRECTS = "/frame/* /bootstrap.html 200\n";
