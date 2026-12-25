import { realpath, stat } from "node:fs/promises";
import { dirname } from "node:path";
import { vocabularyOptions } from "../production-config";
import { vocabularyPages } from "../vocabulary-directories";
import { readStaticExports } from "../static-metadata";
import { readExternalPages } from "../external-pages-store";
import { describeError } from "../http";
import { listFolders, listPages } from "../pages-store";
import type { ActivityIndex } from "./activity";
import { emptyActivity, humanizeSlug, type ExternalRecord, type PageRecord } from "./tree";

/** The page `meta` fields the sidebar uses; `icon` is the icon component's display name. */
export type PageMetaData = { title?: string; description?: string; icon?: string; navOrder?: number; groupOrder?: number };
export type PageMetaLoader = (file: string) => Promise<unknown>;

function optional<T>(file: string, meta: Record<string, unknown>, key: string, type: "string" | "number"): T | undefined {
  const value = meta[key];
  if (value === undefined) return undefined;
  if (typeof value !== type) throw new Error(`${file}: page meta.${key} must be a ${type}`);
  return value as T;
}

function iconName(file: string, icon: unknown): string | undefined {
  if (icon === undefined || typeof icon === "string") return icon;
  if (typeof icon !== "function" && (typeof icon !== "object" || icon === null)) {
    throw new Error(`${file}: page meta.icon must be an icon component or a name`);
  }
  // An anonymous component has no name the client could resolve; it keeps the default icon.
  const { displayName, name } = icon as { displayName?: unknown; name?: unknown };
  const label = displayName ?? name;
  return typeof label === "string" && label ? label : undefined;
}

export function pageMetaData(file: string, value: unknown): PageMetaData {
  if (value === undefined) return {};
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`${file}: page meta must be an object`);
  const meta = value as Record<string, unknown>;
  const icon = iconName(file, meta["icon"]);
  const title = optional<string>(file, meta, "title", "string");
  const description = optional<string>(file, meta, "description", "string");
  const navOrder = optional<number>(file, meta, "navOrder", "number");
  const groupOrder = optional<number>(file, meta, "groupOrder", "number");
  return {
    ...(title !== undefined ? { title } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(icon !== undefined ? { icon } : {}),
    ...(navOrder !== undefined ? { navOrder } : {}),
    ...(groupOrder !== undefined ? { groupOrder } : {}),
  };
}

export type PagesSource = {
  records(input: { updates: Record<string, string>; activity: ActivityIndex }): Promise<PageRecord[]>;
  folders(): string[];
  clearMeta(): void;
};

/**
 * Pages come from `src/pages` with the registry's filename rules (the slugs of
 * `pageUpdates`). Only `.tsx` pages declare `meta`; it is read through
 * `loadMeta` and cached per file and mtime.
 */
export function pagesSource({ pagesDir, loadMeta }: { pagesDir: string; loadMeta?: PageMetaLoader | undefined }): PagesSource {
  const cache = new Map<string, PageMetaData>();
  const metaFor = async (file: string, mtime: string): Promise<PageMetaData> => {
    if (!loadMeta || !file.endsWith(".tsx")) return {};
    const key = `${file}\0${mtime}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const meta = pageMetaData(file, await loadMeta(file));
    cache.set(key, meta);
    return meta;
  };
  return {
    records: ({ updates, activity }) => {
      const pages = new Map(listPages(pagesDir).map((page) => [page.slug, page]));
      return Promise.all(
        Object.entries(updates).map(async ([slug, mtime]): Promise<PageRecord> => {
          const page = pages.get(slug);
          if (!page) throw new Error(`src/pages has no file for page slug "${slug}"`);
          // A broken page says why in the sidebar; the others still load.
          let { error } = page;
          let meta: PageMetaData = {};
          if (!error) {
            try {
              meta = await metaFor(page.files[0]!, mtime);
            } catch (cause) {
              error = describeError(cause);
            }
          }
          const description = error ?? meta.description;
          return {
            slug,
            title: error ? `${humanizeSlug(slug)} (error)` : meta.title ?? humanizeSlug(slug),
            ...(description !== undefined ? { description } : {}),
            ...(meta.icon !== undefined ? { icon: meta.icon } : {}),
            ...(meta.navOrder !== undefined ? { navOrder: meta.navOrder } : {}),
            ...(meta.groupOrder !== undefined ? { groupOrder: meta.groupOrder } : {}),
            activity: activity.get(slug) ?? emptyActivity(),
          };
        }),
      );
    },
    folders: () => listFolders(pagesDir),
    clearMeta: () => cache.clear(),
  };
}

export function externalRecords(dir: string, activity: ActivityIndex): ExternalRecord[] {
  return readExternalPages(dir).map((page) => ({ id: page.id, title: page.title, urls: page.urls, activity: activity.get(page.id) ?? emptyActivity() }));
}

export async function vocabularyRecords(options: { pagesDir: string; activity: ActivityIndex }): Promise<PageRecord[]> {
  const pagesDir = await realpath(options.pagesDir);
  const vocabulary = await vocabularyOptions({ root: dirname(dirname(pagesDir)), pagesDir });
  const pages = (await vocabularyPages(vocabulary)).filter(page => !page.file.startsWith(pagesDir + "/"));
  return Promise.all(pages.map(async page => {
    const meta = pageMetaData(page.file, readStaticExports({ file: page.file, roots: vocabulary.sourceRoots.map(root => root.directory), names: ["meta"] })["meta"]);
    return { ...meta, slug: page.slug, title: meta.title ?? page.alias, activity: { ...(options.activity.get(page.slug) ?? emptyActivity()), updated: (await stat(page.file)).mtimeMs } };
  }));
}
