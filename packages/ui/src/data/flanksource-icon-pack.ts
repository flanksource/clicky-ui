import { lazyModule } from "./lazy-module";

/** `@flanksource/icons/mi` is megabytes of paths, so it is fetched the first time an icon renders. */
export const iconPack = lazyModule("@flanksource/icons/mi", () => import("@flanksource/icons/mi"));
