import { lazy, Suspense } from "react";
import { Icon } from "../../data/Icon";
import { UiLoader } from "../../icons";
import type { EmbeddedPlaygroundProps } from "./EmbeddedPlayground.tsx";

// The only path from the profile editor and the JSONPath field to Monaco:
// `import()` keeps the editor, its language registrations and the packaged
// catalogue out of the static graph of every page that merely has a Test button.
const Loaded = lazy(() =>
  import("./EmbeddedPlayground.tsx").then((module) => ({ default: module.EmbeddedPlayground })),
);

/** `EmbeddedPlayground`, loaded when first opened. */
export function LazyEmbeddedPlayground(props: EmbeddedPlaygroundProps) {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center p-8 text-sm text-muted-foreground">
          <Icon icon={UiLoader} className="mr-2 animate-spin" />
          Loading editor
        </div>
      }
    >
      <Loaded {...props} />
    </Suspense>
  );
}
