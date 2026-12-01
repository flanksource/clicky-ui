# Developer library links

A link replaces a managed library's published entries with checkout source and uses that checkout's runtime fragment, converted CommonJS modules, constants, and generated files. Both `profile.links: "allow"` and the host's `developerOverrides: true` are required. Overrides are session state: keep the published lock and pass a composed copy to `PageFrame.open.lock`.

A link behaves like a pnpm workspace link. The link build runs once and records only what needs a build: the third-party runtime fragment, the entry map, build-time constants, generated-file commands, converted CommonJS and the package's dependency and `sideEffects` facts (`LinkBuild`, manifest `link: 2`). The checkout's own import graph is not recorded. The service worker resolves each import of a linked source module against the checkout when the module is requested, through the same transport that reads the module (`./x`, `../x`, extensionless names, `index.*` files, in the order `.tsx .ts .jsx .js .cjs .json`, plus `.mdx .md` for Markdown pages). An import that leaves the checkout, or names a file the checkout lacks, fails with the importing file, the specifier and the missing path.

| Change in the checkout | Needs a link rebuild |
| --- | --- |
| Editing a source file, including adding or removing relative imports, adding a new source file, changing its exports or deleting a file | No |
| Editing a barrel (a module of `export * from` / `export { x } from`) | No; imports through it are placed again |
| A new third-party package that the checkout's runtime fragment lacks | Yes. The import fails with `is missing from the checkout runtime fragment; add the dependency to the checkout and re-run buildLinkRuntime` |
| A new CommonJS source file, or an edit of a converted one | Yes. A CommonJS file with no conversion fails with `is CommonJS but has no conversion in the link build; re-run buildLinkRuntime` |
| A new entry point (`entries`), changed build constants (`defines`) or changed `package.json` dependencies or `sideEffects` | Yes |
| Generated files (for clicky-ui, `src/icons`) | Run the generation command that the missing-file error names |

A link installed from a version 1 manifest (the previous format, which recorded the import graph) is refused with an instruction to rebuild.

## Build a checkout

Build the library normally first. For clicky-ui, generate icons with `pnpm --filter @flanksource/clicky-ui build:icons`. Link preparation calls the existing `buildLibraryRuntime` and writes `dist/runtime/link.json` alongside its fragment, barrels, and the development runtime.

Provide an entrypoints JSON file mapping published specifiers to checkout source paths. For example:

```json
{
  "@flanksource/clicky-ui/data": "src/data.ts",
  "@flanksource/clicky-ui/icons": "src/icons.ts"
}
```

Provide a build-inputs JSON file containing the checkout's actual constants (`__CLICKY_COMMIT__`, `__CLICKY_TAG__`, `__CLICKY_DATE__`, and `__CLICKY_DIRTY__` for clicky-ui). They are injected into linked source modules. Values must be strings, booleans, or numbers. Missing generated icons fail with the icon-generation command.

From the repository root:

```sh
pnpm --filter @flanksource/page-runtime exec tsx src/link/build-cli.ts --library /absolute/checkout --entries /absolute/entrypoints.json --defines /absolute/build-inputs.json
pnpm --filter @flanksource/page-runtime exec tsx src/link/examples/server.ts /absolute/checkout 8790
```

For facet, add `--base /absolute/clicky-ui/dist/runtime/importmap.json` so preparation inherits clicky-ui's singletons. The source server binds to loopback, supports CORS, and serves unchanged checkout files. A request for a path that is a directory or absent must answer 404, because the worker probes candidate files such as `./x.tsx` and `./x/index.ts` to resolve an import; any other failure status is reported as an error. Both transports use the same link manifest. Source edits need no build, whatever they change within the checkout; only the changes in the table above require running the link build again and reinstalling the link.

The Node API is `buildLinkRuntime({ libraryDir, outDir, entries, defines, base?, generated?, pageSources? })` from `src/link/build.ts`. The build still walks the entries' import graph once, to find CommonJS to convert and to fail early on a dependency the fragment lacks, but stores none of it. `generated` maps additional required checkout paths to the commands that create them. `base` is the base library's fragment. `entries` explicitly names the source entry points to expose; `defines` comes from the checkout, and `outDir` should be its `dist/runtime` directory.

## Host API

The typed host entry point is `src/host/link/index.ts`, exported as `@flanksource/page-runtime/host/link`.

```ts
import { connectLinkRuntime, createLinkHost } from "@flanksource/page-runtime/host/link";

const connection = await connectLinkRuntime({ runtimeOrigin, profile, developerOverrides: true });
const links = createLinkHost({ profile, developerOverrides: true, transport: connection.request });
await links.restore();
await links.server({ id: "ui", url: "http://127.0.0.1:8790/" });
const lock = links.override({ lock: publishedLock, ids: ["ui"] });
const unregister = links.registerFrame({ id: pageId, links: ["ui"], reload: reloadPreviewUntilReady });
const watcher = links.watch("ui");
await watcher.start({ onError: showLinkError });
```

Activate the runtime service worker with a runtime frame before calling `connectLinkRuntime`. The connection opens a hidden runtime-origin relay and validates the parent origin, source window, session, and deployment policy. Pass `lock` into the existing open message or `PageFrame.open`. Reinstalling a checkout clears its compiled pointers. `restore()` reloads descriptors and directory handles from host-origin IndexedDB and reconnects their worker state; invoke it on host startup. `list()` returns installed links.

For a folder button, call `links.pickFolder({ id: "ui" })` directly from the click handler. An existing granted handle can be passed to `links.folder({ id: "ui", directory })`. Directory handles stay in host-origin IndexedDB. The worker asks for file bytes over a session-bound relay; no cross-origin handle transfer is attempted. Revoked permissions and disconnected hosts produce errors. Chromium's native `FileSystemObserver` is used when available; otherwise the same content-hash polling path is used. Servers always use polling, at 25 ms by default. Change detection watches checkout files the worker has read, whether it served them or read them to place an import through a barrel, and compares against the hashes it read, including edits before the first scan. A file the worker serves for the first time, such as a newly added one, is watched from then on; an invalidated file leaves the watched set until it is served again, and a watched file that disappears counts as changed.

`invalidate(id, paths)` invalidates only those modules before reloading registered frames using that link. The `reload` callback should send the existing bridge reload message and return a promise that resolves on the frame's ready status; polling then waits for rendering to finish. Unrelated frames retain their documents. Runtime-version and content hashes key compiled cache entries. Canonical URLs name no page: the worker takes each request's page and link context from the frame (or page-spawned worker) that made it, so the frame import map and rewritten imports use the same singleton URLs in every page. Library modules are cached compiled but not yet rewritten, keyed by their source and link build, and shared by every page; each page rewrites the module's imports through its own import map once, and that rewrite is cached by page context and source hash. Page modules are cached whole per page context. Page candidates feed the existing runtime CSS candidate endpoint.

Barrels. Published (dist) and third-party barrels come from the link's `barrels` index, which the build derives from the fragment. Barrels in checkout source are flattened by the worker from the live files: an import `import { A } from "./data"` of a barrel in checkout source is rewritten to import `A` from the module that defines it, following `export { A } from` and `export *` through modules the package's `sideEffects` and the module's own imports allow a bundler to skip, and reading only the files the name passes through. A precomputed index cannot do this once source may change without a build, because an unchanged importer's cached rewrite would keep pointing at the old definition. So an output that flattened a barrel is stamped with the worker's barrel epoch and discarded when a file that decided a placement (a barrel, or a star re-export target) is invalidated; editing an ordinary module does not move the epoch, so only the edited module recompiles. Only the importer's rewrite is recomputed, never its compilation.

Linked responses carry per-request `x-link-activity` metadata, which the outer router validates and projects into `Server-Timing` and the host activity stream. Fetch, integrity, compile and rewrite timings include work completed before a failure. Cache entries persist source/output sizes, never elapsed timings: the first persistent read reports `storage`, later reads report `memory`, and a content hit after invalidation preserves the fresh source-read cost. Server/package origins use their actual URLs and expose encoded transfer bytes when `Content-Length` is available; native folder reads have no network origin and transfer zero bytes. Generated agent and JSX shim modules report their generation and rewrite work separately.

Generated agent/shim output is cached by the link context and original source hash. The agent source is still fetched and hashed on each request, so changed runtime files invalidate the transform; a cache hit retains that fetch/transfer cost and reports zero rewrite work. Installed context links are reused for policy checks rather than rescanning the complete import map for every cached module.

On teardown, call `await watcher.stop()`, `unregister()`, `await links.close()`, and `connection.close()`. To unlink, stop its watcher, call `await links.remove(id)`, and reopen affected frames with their published lock.

## Verification

Focused unit checks:

```sh
gavel test --work-dir ./packages/page-runtime --framework vitest --recursive=false -- src/link src/sw/link-route.test.ts src/sw/link-source.test.ts src/sw/link-markdown.test.ts
```

Chromium checks (agent-browser owns the browser and Gavel holds the test slot). Gavel does not forward a space-separated `--config` after `--`, so pass the config with `--extra-args`:

```sh
gavel test vitest --work-dir ./packages/page-runtime --recursive=false --extra-args=--config=src/link/vitest.browser.config.ts
```

The browser fixture copies the real clicky-ui source, builds its runtime set, renders DataTable and Version, checks a cold and warm load, then adds a new source file and imports it from Version without rebuilding the link (asserting that exactly Version and the new file recompile, that the link manifest on disk is unchanged, and that an edit of the new file recompiles only that file), edits Version twelve times, checks exact recompile sets and the unlinked control, and then verifies folder reads using an IndexedDB-persisted OPFS directory handle. It writes `.tmp/H-link/browser-results.json` and a screenshot. This does not automate the native folder picker.

For the manual Chromium check, start the standalone fixture:

```sh
pnpm --filter @flanksource/page-runtime exec tsx src/link/testing/server.ts
```

1. Open the printed **Link verification host** URL in desktop Chromium.
2. Click **Link folder**.
3. Select the printed **Folder to select** directory, click **Open**, and grant read access if Chromium asks.
4. Confirm the **Folder linked** status and the DataTable and Version preview.
5. In that copied directory, edit `src/data/Version.tsx`, changing `revision-0` to another visible value. Confirm the linked preview changes and the **Unlinked control** frame stays loaded.
6. Reload the host and grant read access again if Chromium requires it. Confirm the persisted directory can be reconnected. Cancel or deny the picker once and confirm the error is visible.

The historical spike reported an occasional approximately three-second warm/early-edit stall. The product fixture guards warm reload and the first two edits below one second in addition to the 300 ms edit p50 and 15 s cold budget. A passing guard demonstrates its absence in that run; it does not establish the cause of the historical spike's stall.

## Reference host

The reference host's library controls use this API. See [the page-host link documentation](../../../../apps/page-host/README.md#developer-library-links) for setup and usage. Its P6 fixture writes `e2e/results/page-host-link.json`; the standalone fixture writes independent measurements under `.tmp/H-link/`.

## Frame-scoped local relay and page roots

For a same-origin-local host, pass `relayPath: "/frame/_link-relay"` to `connectLinkRuntime`. The default remains `/frame/__runtime-link-relay`, matching the runtime's `/frame/` worker scope for existing hosts. Relay documents are dispatched before generic frames; the local relay never requires widening the service-worker scope beyond `/frame/`.

A source link declares `build.pageSources`, an array of `{ root, prefix, editable }`. `root` is a checkout-relative directory, `prefix` is its page-relative mount (empty for the primary pages directory), and `editable` grants editable marker projection. `composeLinkOverrides` adds the link ID to each declaration in `lock.pageSources`; worker compilation checks these against the installed link. `pageSourceModule({ page, roots })` selects the linked entry without a host-buffer snapshot. `pageSourcePath({ path, roots })` projects only editable roots; library links and read-only roots keep their noneditable locations. Noncanonical paths and overlapping declarations fail. Compiler markers retain the hash of the original UTF-8 bytes.

`buildLinkRuntime` accepts `pageSources` and prepares CommonJS source entries with the published runtime-set converter and its evaluated named-export analysis. The manifest's `commonjs[path]` stores `{ hash, target }`; the worker forwards the original source to that converted ESM entry only while the original hash matches. Rebuild the link metadata/runtime set after a CommonJS source edit. TypeScript/JSX source edits continue compiling in the worker normally.

For a declared library alias without a `dist` build, use `prepareCommonJsSources` from `@flanksource/page-runtime/link/build`:

```ts
const prepared = await prepareCommonJsSources({
  libraryDir: iconsDirectory,
  outDir: conversionDirectory,
  runtimePath: "dist/runtime/source-commonjs",
  paths: ["mi/index.js"],
  base: clickyFragment,
});
```

`prepared.fragment` supplies the converted closure, `prepared.commonjs` supplies source-to-ESM metadata, and `prepared.files` maps checkout-relative generated URLs to physical output files. Merge these into the declared library link and serve the generated files at those exact URLs. The alias still targets `/link/<id>/mi/index.js`; user imports stay intact. This prepares library artifacts with the existing Node build tool, never page TSX compilation on the server. `compileCommonJsSource` in the worker validates original bytes and emits the forwarding module; missing or stale artifacts fail.
