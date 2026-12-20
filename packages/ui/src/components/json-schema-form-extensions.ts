import type { ReactNode } from "react";
import type {
  FieldControl,
  PostExtension,
  PostExtensionContext,
  PreExtension,
} from "./json-schema-form-types";
import type { RenderContext } from "./json-schema-form-runtime-types";

type RootRows = {
  header?: ReactNode;
  pair?: readonly [string, string];
  relocated?: string[];
};

type RootLayout = (ctx: RenderContext) => RootRows;

export function withRootLayout(pre: PreExtension, rootLayout: RootLayout): PreExtension {
  return Object.assign(pre, { rootLayout });
}

export function rootRows(ctx: RenderContext): RootRows {
  if (ctx.depth !== 0 || ctx.readOnly || ctx.presentation) return {};
  for (const extension of ctx.pre) {
    const { rootLayout }: PreExtension & { rootLayout?: RootLayout } = extension;
    if (rootLayout) return rootLayout(ctx);
  }
  return {};
}

export type FieldNodes = { label: ReactNode; value: ReactNode };

export function applyPostExtensions(
  field: FieldControl,
  nodes: FieldNodes,
  extensions: PostExtension[],
  ctx?: PostExtensionContext,
): FieldNodes {
  return extensions.reduce(
    (current, extension) => extension(field, current, ctx),
    nodes,
  );
}
