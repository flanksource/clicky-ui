import { describe, expect, it, vi } from "vitest";
import type { RuntimeProfile } from "../schema.ts";
import { exampleLink, exampleLock } from "../link/testing-fixtures.ts";
import { memoryCaches, memoryLinkStorage } from "../link/testing-cache.ts";
import { composeLinkOverrides } from "../link/overrides.ts";
import { createLinkRoutes } from "./link-route.ts";
import { BASE_PLUGINS } from "./compiler.ts";
import { compileLinkModule } from "./link-compiler.ts";
import { PAGE_AGENT_URL } from "./runtime-module.ts";

const profile: RuntimeProfile = { runtimeDomain: "runtime.example", embedders: ["https://host.example"], packageOrigin: "https://packages.example", registry: "https://registry.example", managed: {}, policy: { dependencies: "strict" }, minReleaseAgeDays: 0, network: { allow: [] }, csp: { add: {} }, links: "allow", sources: ["host"], readinessTimeoutMs: 1000 };
const origin = "https://runtime.example";

describe("link route compilation and invalidation", () => {
  it("revises host source imports without reloading linked dependency singletons", async () => {
    const link = exampleLink();
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const code = await compileLinkModule({ path: "/src/page.tsx", code: 'import Helper from "./helper"; import React from "react"; export { Helper, React };', lock, links: [link], sources: ["helper.tsx"], query: new URLSearchParams({ revision: "next" }), plugins: BASE_PLUGINS });
    expect(code).toContain('"/src/helper.tsx?revision=next"');
    expect(code).toContain('"/link/checkout/dist/runtime/react.js"');
    const css = await compileLinkModule({ path: "/src/page.css", code: "p { color: blue; }", lock, links: [link], sources: [], query: new URLSearchParams({ revision: "next", module: "" }), plugins: BASE_PLUGINS });
    expect(css).toContain('link.href = "/src/page.css?revision=next"');
  });
  it("resolves a published ESM wrapper's CommonJS remap into the checkout runtime", async () => {
    const link = exampleLink();
    link.build.fragment.integrity["@flanksource/clicky-ui@2.0.0/dist/runtime/postcss.js"] = "sha384-postcss";
    link.build.fragment.remaps["postcss@1/postcss.js"] = "@flanksource/clicky-ui@2.0.0/dist/runtime/postcss.js";
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const code = await compileLinkModule({ path: "/npm/postcss@1/postcss.mjs", code: 'import postcss from "./postcss.js"; export default postcss;', lock, links: [link], sources: [], query: new URLSearchParams(), plugins: BASE_PLUGINS });
    expect(code).toContain('/link/checkout/dist/runtime/postcss.js');
  });
  it("serves the host relay inside the service worker's frame navigation scope", async () => {
    const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store: memoryLinkStorage(), plugins: BASE_PLUGINS, load: async () => { throw new Error("relay must not need a page"); } });
    const response = await handler(new Request(`${origin}/frame/__runtime-link-relay`));
    expect(await response?.text()).toContain("Library link connection");
  });
  it("rewrites runtime agent imports with the checkout's barrel and React context", async () => {
    const link = exampleLink();
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const store = memoryLinkStorage(); await store.put(link);
    const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store, plugins: BASE_PLUGINS, load: async () => ({ lock, files: {} }), fetch: async () => new Response('import {Counter} from "@flanksource/clicky-ui"; import React from "react";') });
    const code = await (await handler(new Request(`${origin}${PAGE_AGENT_URL}?page=page.tsx`)))!.text();
    expect([...code.matchAll(/from "([^"]+)"/g)].map((match) => new URL(match[1]!, origin).pathname)).toEqual(["/link/checkout/src/Counter.tsx", "/link/checkout/dist/runtime/react.js"]);
    expect([...code.matchAll(/from "([^"]+)"/g)].map((match) => new URL(match[1]!, origin).search)).toEqual(["", ""]);
  });
  it("resolves checkout source to the composed singleton from the page's import map", async () => {
    const link = exampleLink();
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const code = await compileLinkModule({ path: "/link/checkout/src/Counter.tsx", code: 'import React from "react"; export default React;', lock, links: [link], sources: [], query: new URLSearchParams(), plugins: BASE_PLUGINS });
    expect(code).toContain("/link/checkout/dist/runtime/react.js");
  });
  it("resolves a local dependency checkout's entry source for a consumer's bare import", async () => {
    const consumer = exampleLink();
    const helper = exampleLink(); helper.id = "helper";
    helper.build = { ...helper.build, library: "@acme/helper", version: "2.0.0", entries: { "@acme/helper": "src/index.ts" }, fragment: { ...helper.build.fragment, name: "@acme/helper", imports: { "@acme/helper": "@acme/helper@2.0.0/index.js" }, scopes: {}, inherits: ["@flanksource/clicky-ui"] }, barrels: { modules: [], barrels: {} } };
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [consumer, helper], profile, developerOverrides: true });
    const code = await compileLinkModule({ path: "/link/checkout/src/Counter.tsx", code: 'import helper from "@acme/helper"; export default helper;', lock, links: [consumer, helper], sources: [], query: new URLSearchParams(), plugins: BASE_PLUGINS });
    expect(code).toContain("/link/helper/src/index.ts");
    expect(code).not.toContain("helper@1.0.0");
  });
  it("caches unchanged modules, recompiles exactly the invalidated module and rewrites page barrels", async () => {
    const link = exampleLink();
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const store = memoryLinkStorage(); await store.put(link);
    let counter = "before"; let fetches = 0;
    const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store, plugins: BASE_PLUGINS, load: async () => ({ lock, files: { "page.tsx": 'import {Counter} from "@flanksource/clicky-ui"; export default Counter;' } }), fetch: async () => { fetches++; return new Response(`export const Counter: string = "${counter}";`); } });
    const load = async (path: string) => { const response = await handler(new Request(`${origin}${path}?page=page.tsx`)); if (!response) throw new Error("missing route"); return response; };
    expect(await (await load("/src/page.tsx")).text()).toContain('/link/checkout/src/Counter.tsx"');
    expect((await load("/link/checkout/src/Counter.tsx")).headers.get("x-link-compiled")).toBe("1");
    expect((await load("/link/checkout/src/untouched.ts")).headers.get("x-link-compiled")).toBe("1");
    counter = "after";
    expect((await load("/link/checkout/src/Counter.tsx")).headers.get("x-link-compiled")).toBe("0");
    const invalidated = await handler(new Request(`${origin}/link/_control`, { method: "POST", body: JSON.stringify({ developerOverrides: true, command: { type: "invalidate", id: link.id, paths: ["src/Counter.tsx"] } }) }));
    expect(invalidated?.status).toBe(200);
    expect(await (await load("/link/checkout/src/Counter.tsx")).text()).toContain("after");
    expect((await load("/link/checkout/src/untouched.ts")).headers.get("x-link-compiled")).toBe("0");
    expect(fetches).toBe(3);
  });
  it("keeps linked library modules cached and recompiles only the page source when a page file changes", async () => {
    const link = exampleLink();
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const saved = { lock, files: { "page.tsx": 'import {Counter} from "@flanksource/clicky-ui"; export const label = "first"; export default Counter;' } };
    const store = memoryLinkStorage(); await store.put(link);
    let fetches = 0;
    const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store, plugins: BASE_PLUGINS, load: async () => saved, fetch: async () => { fetches++; return new Response('export const Counter: string = "counter";'); } });
    const load = async (path: string) => { const response = await handler(new Request(`${origin}${path}?page=page.tsx`)); if (!response) throw new Error("missing route"); return response; };
    await load("/src/page.tsx");
    expect((await load("/link/checkout/src/Counter.tsx")).headers.get("x-link-compiled")).toBe("1");
    saved.files["page.tsx"] = saved.files["page.tsx"].replace('"first"', '"second"');
    const page = await load("/src/page.tsx");
    const counter = await load("/link/checkout/src/Counter.tsx");
    expect({ page: page.headers.get("x-link-compiled"), edited: (await page.text()).includes('"second"'), counter: counter.headers.get("x-link-compiled"), fetches }).toEqual({ page: "1", edited: true, counter: "0", fetches: 1 });
  });
  it("compiles a library module once for every page and rewrites its imports through each page's import map", async () => {
    const link = exampleLink();
    const base = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const withAcme = (page: string, version: string, extra: Record<string, string> = {}) => ({ ...base, page, map: { imports: { ...base.map.imports, acme: `/npm/acme@${version}/index.js`, ...extra }, scopes: base.map.scopes }, integrity: { ...base.integrity, [`acme@${version}/index.js`]: "sha384-acme", ...Object.fromEntries(Object.values(extra).map((target) => [target.slice(5), "sha384-extra"])) } });
    const pages: Record<string, { lock: typeof base; files: Record<string, string> }> = {
      "page.tsx": { lock: withAcme("page.tsx", "1.0.0"), files: { "page.tsx": "export default 1;" } },
      "icons.tsx": { lock: withAcme("icons.tsx", "1.0.0", { "@acme/icons": "/npm/@acme/icons@1.0.0/index.js" }), files: { "icons.tsx": "export default 2;", "helper.ts": "export const helper = 1;" } },
      "upgraded.tsx": { lock: withAcme("upgraded.tsx", "2.0.0"), files: { "upgraded.tsx": "export default 3;" } },
    };
    const store = memoryLinkStorage(); await store.put(link);
    let fetches = 0;
    const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store, plugins: BASE_PLUGINS, load: async (page) => pages[page]!, fetch: async () => { fetches++; return new Response('import { acme } from "acme"; export const Counter: string = acme;'); } });
    const load = async (page: string) => { const response = (await handler(new Request(`${origin}/link/checkout/src/Counter.tsx?page=${page}`)))!; return { compiled: response.headers.get("x-link-compiled"), acme: /from "([^"]+)"/.exec(await response.text())?.[1] }; };
    expect({ first: await load("page.tsx"), extraPackage: await load("icons.tsx"), otherVersion: await load("upgraded.tsx"), fetches }).toEqual({
      first: { compiled: "1", acme: "/npm/acme@1.0.0/index.js" },
      extraPackage: { compiled: "0", acme: "/npm/acme@1.0.0/index.js" },
      otherVersion: { compiled: "0", acme: "/npm/acme@2.0.0/index.js" },
      fetches: 1,
    });
  });
  describe("workspace-style resolution of checkout source", () => {
    const setup = async (files: Record<string, string>, sideEffects?: boolean) => {
      const link = exampleLink();
      if (sideEffects !== undefined) link.build.package = { sideEffects };
      const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
      const store = memoryLinkStorage(); await store.put(link);
      const requested: string[] = [];
      const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store, plugins: BASE_PLUGINS, load: async () => ({ lock, files: {} }), fetch: async (input) => {
        const path = decodeURIComponent(new URL(String(input)).pathname.slice(1)); requested.push(path);
        return path in files ? new Response(files[path]) : new Response("missing", { status: 404 });
      } });
      const load = async (path: string) => { const response = await handler(new Request(`${origin}/link/checkout/${path}?page=page.tsx`)); if (!response) throw new Error("missing route"); return response; };
      const control = (command: object) => handler(new Request(`${origin}/link/_control`, { method: "POST", body: JSON.stringify({ developerOverrides: true, command }) }));
      const urls = async (path: string) => [...(await (await load(path)).text()).matchAll(/from "([^"]+)"/g)].map((match) => new URL(match[1]!, origin).pathname);
      return { files, requested, load, control, urls };
    };
    it("resolves relative, extensionless, index and parent imports without any link metadata", async () => {
      const { urls } = await setup({
        "src/index.ts": 'export * from "./Counter"; export * from "./cells"; export * from "../src/data/rows.json"; export * from "./styles.css?raw";',
        "src/Counter.tsx": "export const Counter = 1;", "src/cells/index.ts": "export const Cell = 1;", "src/data/rows.json": "[]", "src/styles.css": "p {}",
      });
      expect(await urls("src/index.ts")).toEqual(["/link/checkout/src/Counter.tsx", "/link/checkout/src/cells/index.ts", "/link/checkout/src/data/rows.json", "/link/checkout/src/styles.css"]);
    });
    it("loads a file added after the link build, recompiling only the edited module and the new one", async () => {
      const { files, load, control, urls } = await setup({ "src/index.ts": 'export * from "./Counter";', "src/Counter.tsx": "export const Counter = 1;", "src/untouched.ts": "export const untouched = 1;" });
      const compiled = async (path: string) => (await load(path)).headers.get("x-link-compiled");
      expect({ index: await compiled("src/index.ts"), counter: await compiled("src/Counter.tsx"), untouched: await compiled("src/untouched.ts") }).toEqual({ index: "1", counter: "1", untouched: "1" });
      files["src/index.ts"] = 'export * from "./Counter"; export * from "./Added";'; files["src/Added.ts"] = "export const Added = 1;";
      expect((await control({ type: "invalidate", id: "checkout", paths: ["src/index.ts"] }))?.status).toBe(200);
      expect(await urls("src/index.ts")).toEqual(["/link/checkout/src/Counter.tsx", "/link/checkout/src/Added.ts"]);
      expect({ index: await compiled("src/index.ts"), added: await compiled("src/Added.ts"), counter: await compiled("src/Counter.tsx"), untouched: await compiled("src/untouched.ts") }).toEqual({ index: "0", added: "1", counter: "0", untouched: "0" });
    });
    it("reports the new file among the watched sources once it is served and drops an invalidated one until it is served again", async () => {
      const { files, load, control } = await setup({ "src/index.ts": 'export * from "./Counter";', "src/Counter.tsx": "export const Counter = 1;" });
      const watched = async () => Object.keys(((await (await control({ type: "files", id: "checkout" }))!.json()) as { files: Record<string, string> }).files).sort();
      await load("src/index.ts"); await load("src/Counter.tsx");
      expect(await watched()).toEqual(["src/Counter.tsx", "src/index.ts"]);
      files["src/index.ts"] = 'export * from "./Added";'; files["src/Added.ts"] = "export const Added = 1;"; delete files["src/Counter.tsx"];
      await control({ type: "invalidate", id: "checkout", paths: ["src/index.ts", "src/Counter.tsx"] });
      expect(await watched()).toEqual([]);
      await load("src/index.ts"); await load("src/Added.ts");
      expect(await watched()).toEqual(["src/Added.ts", "src/index.ts"]);
    });
    it("does not treat the runtime fragment's built files as watched source", async () => {
      const { load, control } = await setup({ "dist/runtime/react.js": "export default {};" });
      await load("dist/runtime/react.js");
      expect(((await (await control({ type: "files", id: "checkout" }))!.json()) as { files: Record<string, string> }).files).toEqual({});
    });
    describe("barrels in checkout source", () => {
      const sources = {
        "src/app.ts": 'import { Cell, Other } from "./data"; export { Cell, Other };',
        "src/data.ts": 'export { Cell } from "./cells/Cell"; export * from "./cells/more";',
        "src/cells/Cell.tsx": "export const Cell = 1;", "src/cells/more.ts": "export const Other = 2;",
      };
      it("imports each name from the module that defines it when the package declares no side effects", async () => {
        const { urls } = await setup({ ...sources }, false);
        expect((await urls("src/app.ts")).sort()).toEqual(["/link/checkout/src/cells/Cell.tsx", "/link/checkout/src/cells/more.ts"]);
      });
      it("keeps the barrel when the package may have side effects", async () => {
        const { urls } = await setup({ ...sources });
        expect(await urls("src/app.ts")).toEqual(["/link/checkout/src/data.ts"]);
      });
      it("keeps the barrel when it imports a module for its side effects", async () => {
        const { urls } = await setup({ ...sources, "src/data.ts": 'import "./cells/polyfill"; export { Cell } from "./cells/Cell"; export * from "./cells/more";', "src/cells/polyfill.ts": "" }, false);
        expect(await urls("src/app.ts")).toEqual(["/link/checkout/src/data.ts"]);
      });
      it("keeps the barrel when two star re-exports provide the same name", async () => {
        const { urls } = await setup({ ...sources, "src/data.ts": 'export * from "./cells/more"; export * from "./cells/again";', "src/cells/again.ts": "export const Other = 3;", "src/app.ts": 'import { Other } from "./data"; export { Other };' }, false);
        expect(await urls("src/app.ts")).toEqual(["/link/checkout/src/data.ts"]);
      });
      it("watches the barrel and re-places a name when the barrel is edited, without recompiling the importer", async () => {
        const { files, load, control, urls } = await setup({ ...sources }, false);
        await urls("src/app.ts");
        const watched = async () => Object.keys(((await (await control({ type: "files", id: "checkout" }))!.json()) as { files: Record<string, string> }).files);
        expect(await watched()).toContain("src/data.ts");
        files["src/data.ts"] = 'export { Cell } from "./cells/Moved"; export * from "./cells/more";'; files["src/cells/Moved.tsx"] = "export const Cell = 3;";
        await control({ type: "invalidate", id: "checkout", paths: ["src/data.ts"] });
        expect((await urls("src/app.ts")).sort()).toEqual(["/link/checkout/src/cells/Moved.tsx", "/link/checkout/src/cells/more.ts"]);
        expect((await load("src/app.ts")).headers.get("x-link-compiled")).toBe("0");
      });
      it("does not move an importer's placement when an unrelated leaf is edited", async () => {
        const { files, load, control, urls } = await setup({ ...sources }, false);
        await urls("src/app.ts"); await load("src/cells/Cell.tsx");
        files["src/cells/Cell.tsx"] = "export const Cell = 99;";
        await control({ type: "invalidate", id: "checkout", paths: ["src/cells/Cell.tsx"] });
        expect(await urls("src/app.ts")).toContain("/link/checkout/src/cells/Cell.tsx");
      });
    });
    it("names the missing path when an import has no file", async () => {
      const { load } = await setup({ "src/index.ts": 'export * from "./Gone";' });
      await expect(load("src/index.ts")).rejects.toMatchObject({ detail: { phase: "link", message: expect.stringMatching(/src\/index\.ts.*\.\/Gone.*missing checkout file src\/Gone/) } });
    });
    it("refuses an import that leaves the checkout", async () => {
      const { load } = await setup({ "src/index.ts": 'export * from "../../outside";' });
      await expect(load("src/index.ts")).rejects.toMatchObject({ detail: { message: expect.stringContaining("escapes the checkout") } });
    });
    it("tells the developer to re-run the link build for a dependency missing from the fragment", async () => {
      const { load } = await setup({ "src/index.ts": 'import "left-pad";' });
      await expect(load("src/index.ts")).rejects.toMatchObject({ detail: { message: expect.stringMatching(/left-pad is missing from the checkout runtime fragment.*re-run buildLinkRuntime/) } });
    });
    it("tells the developer to re-run the link build for CommonJS that has no conversion", async () => {
      const { load } = await setup({ "src/legacy.cjs": "module.exports = { value: 1 };" });
      await expect(load("src/legacy.cjs")).rejects.toMatchObject({ detail: { message: expect.stringMatching(/src\/legacy\.cjs is CommonJS but has no conversion.*re-run buildLinkRuntime/) } });
    });
    it("injects the checkout's build constants into source modules", async () => {
      const { load } = await setup({ "src/index.ts": "export const commit = __CHECKOUT__;" });
      expect(await (await load("src/index.ts")).text()).toContain('const __CHECKOUT__ = "local-commit";');
    });
  });
  it.each([false, true])("denies link installation with developer overrides %s on a deny profile", async (developerOverrides) => {
    const handler = createLinkRoutes({ origin, version: "test", profile: { ...profile, links: "deny" }, caches: memoryCaches(), store: memoryLinkStorage(), plugins: BASE_PLUGINS, load: async () => ({ lock: exampleLock(), files: {} }) });
    const response = await handler(new Request(`${origin}/link/_control`, { method: "POST", body: JSON.stringify({ developerOverrides, command: { type: "install", link: exampleLink() } }) }));
    expect(response?.status).toBe(403);
  });
  it("requires a literal developer override grant at the worker boundary", async () => {
    const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store: memoryLinkStorage(), plugins: BASE_PLUGINS, load: async () => ({ lock: exampleLock(), files: {} }) });
    const response = await handler(new Request(`${origin}/link/_control`, { method: "POST", body: JSON.stringify({ developerOverrides: "true", command: { type: "install", link: exampleLink() } }) }));
    expect(response?.status).toBe(403);
    expect(await response?.text()).toBe("Link control request rejected");
  });
  it("rejects linked requests outside the page override", async () => {
    const handler = createLinkRoutes({ origin, version: "test", profile, caches: memoryCaches(), store: memoryLinkStorage(), plugins: BASE_PLUGINS, load: async () => ({ lock: exampleLock(), files: {} }) });
    await expect(handler(new Request(`${origin}/link/checkout/src/Counter.tsx?page=page.tsx`))).rejects.toMatchObject({ detail: { phase: "link" } });
  });
  it("uses identical React URLs in the frame import map and compiled page", async () => {
    const link = exampleLink();
    const lock = composeLinkOverrides({ lock: exampleLock(), links: [link], profile, developerOverrides: true });
    const saved: { lock: typeof lock; files: Record<string, string> } = { lock, files: { "page.tsx": 'import React from "react"; export default React;' } };
    const caches = memoryCaches();
    await (await caches.open("page-runtime-test-pages")).put(`${origin}/__runtime/pages/page.tsx`, Response.json(saved));
    const store = memoryLinkStorage(); await store.put(link);
    const handler = createLinkRoutes({ origin, version: "test", profile, caches, store, plugins: BASE_PLUGINS, load: async () => saved });
    const hashing = vi.spyOn(crypto.subtle, "digest");
    const document = await (await handler(new Request(`${origin}/frame/page.tsx`)))!.text();
    hashing.mockClear();
    await handler(new Request(`${origin}/frame/page.tsx`));
    expect(hashing).not.toHaveBeenCalled();
    saved.files["page.tsx"] = "export default () => null;";
    await handler(new Request(`${origin}/frame/page.tsx`));
    expect(hashing).not.toHaveBeenCalled();
    saved.files["helper.ts"] = "export const helper = 1;";
    await handler(new Request(`${origin}/frame/page.tsx`));
    expect(hashing).toHaveBeenCalledTimes(1);
    delete saved.files["helper.ts"];
    saved.files["page.tsx"] = 'import React from "react"; export default React;';
    hashing.mockRestore();
    const config = JSON.parse(/id="page-runtime-config">(.*?)<\/script>/.exec(document)![1]!);
    const page = await (await handler(new Request(`${origin}${config.entry}?page=page.tsx`)))!.text();
    expect(page).toContain(JSON.stringify(config.lock.map.imports.react));
    expect(new URL(config.lock.map.imports.react, origin).search).toBe("");
  });
});
