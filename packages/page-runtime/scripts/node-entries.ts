// Node refuses to strip TypeScript under node_modules, so the published package (publishConfig.exports) points
// these Node-side entries at compiled modules; the workspace keeps importing the sources.
export const NODE_ENTRIES = {
  styles: "src/styles.ts",
  schema: "src/schema.ts",
  catalog: "src/publication/schema.ts",
  publication: "src/publication/index.ts",
  "publication/cli": "scripts/run-package-build.ts",
  dev: "src/dev/index.ts",
  composition: "src/composition.ts",
} as const;
