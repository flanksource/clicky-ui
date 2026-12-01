import type { LibraryLink } from "./types.ts";
import { MissingLinkFileError, missingLinkFile } from "./validation.ts";

/** The extension order of `buildLinkRuntime`'s checkout resolver. */
export const SOURCE_EXTENSIONS = [".tsx", ".ts", ".jsx", ".js", ".cjs", ".json"];
/** The worker also resolves Markdown page sources, after the build's extensions. */
const CHECKOUT_EXTENSIONS = [...SOURCE_EXTENSIONS, ".mdx", ".md"];

/**
 * Resolves a relative import of a checkout module against the checkout itself, the way a workspace link
 * would: exact file (when the request has an extension), then each extension, then a directory index.
 * `exists` reports whether a checkout-relative path is a file and must throw on anything but absence.
 */
export async function resolveCheckoutImport(options: { link: LibraryLink; importer: string; specifier: string; exists(path: string): Promise<boolean> }): Promise<string> {
  const { importer, specifier } = options;
  const request = specifier.split(/[?#]/)[0]!;
  const segments = importer.split("/").slice(0, -1);
  for (const part of request.split("/")) {
    if (part === "" || part === ".") continue;
    if (part !== "..") { segments.push(part); continue; }
    if (!segments.length) throw new Error(`${importer}: import ${specifier} escapes the checkout`);
    segments.pop();
  }
  const base = segments.join("/");
  const directoryOnly = request.endsWith("/") || /(?:^|\/)\.{1,2}$/.test(request);
  const index = (extension: string) => base ? `${base}/index${extension}` : `index${extension}`;
  const candidates = directoryOnly ? CHECKOUT_EXTENSIONS.map(index) : [...(segments.at(-1)?.includes(".") ? [base] : []), ...CHECKOUT_EXTENSIONS.map((extension) => `${base}${extension}`), ...CHECKOUT_EXTENSIONS.map(index)];
  // Candidates are probed in order and one at a time: a barrel can hold thousands of imports, and most resolve on the first or second.
  for (const candidate of candidates) if (await options.exists(candidate)) return candidate;
  throw new MissingLinkFileError(`${importer}: import ${specifier}: ${missingLinkFile(options.link, base).message}`, base);
}
