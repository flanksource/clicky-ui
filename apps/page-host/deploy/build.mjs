// Assembles the two static sites `pnpm --filter page-host deploy:*` uploads:
// dist/runtime, the page runtime's origin, and dist/playground, this app.
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deployedProfile, RUNTIME_FILES, RUNTIME_REDIRECTS, runtimeHeaders } from "./runtime-site.ts";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const assets = resolve(app, "../../packages/page-runtime/dist/static");
const runtimeOrigin = process.env.PAGE_RUNTIME_ORIGIN ?? "https://clicky-ui-page-runtime.flanksource.workers.dev";
const playgroundOrigin = process.env.PAGE_HOST_ORIGIN ?? "https://clicky-ui-playground.flanksource.workers.dev";
// Other apps that may show pages through this runtime, separated by spaces.
const site = { runtimeOrigin, embedders: [playgroundOrigin, ...(process.env.PAGE_EMBEDDERS ?? "").split(/\s+/).filter(Boolean)] };
const profile = deployedProfile(site);

const runtime = join(app, "dist/runtime");
await rm(runtime, { recursive: true, force: true });
await mkdir(runtime, { recursive: true });
await Promise.all(RUNTIME_FILES.map((file) => copyFile(join(assets, file), join(runtime, file))));
await writeFile(join(runtime, "profile.json"), `${JSON.stringify(profile, null, 2)}\n`);
await writeFile(join(runtime, "_headers"), runtimeHeaders(site));
await writeFile(join(runtime, "_redirects"), RUNTIME_REDIRECTS);

const playground = join(app, "dist/playground");
const built = spawnSync("pnpm", ["exec", "vite", "build", "--outDir", playground, "--emptyOutDir"], {
  cwd: app, stdio: "inherit", env: { ...process.env, NODE_ENV: "production", VITE_PAGE_RUNTIME_ORIGIN: runtimeOrigin },
});
if (built.status !== 0) process.exit(built.status ?? 1);
await writeFile(join(playground, "_headers"), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: frame-ancestors 'self'

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);
