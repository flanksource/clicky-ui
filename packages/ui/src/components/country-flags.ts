import { useEffect, useState } from "react";
import { COMMON_FLAGS } from "./country-flags-common";

type FlagStrings = Readonly<Record<string, string | undefined>>;

let allFlags: FlagStrings | undefined;
let loading: Promise<FlagStrings> | undefined;

/** Loads the flags that are not built in. A failed load is retried by the next caller. */
// The SVG strings, not country-flag-icons/react: that entry imports react without
// declaring it, so it cannot be resolved from a consumer's isolated install.
export function loadAllFlags(): Promise<FlagStrings> {
  loading ??= import("country-flag-icons/string/3x2").then(
    (module) => (allFlags = module as FlagStrings),
    (error: unknown) => {
      loading = undefined;
      throw error;
    },
  );
  return loading;
}

const FLAG_SVG =
  /^<svg (?:xmlns=["'][^"']+["'] )?viewBox=["']([^"']+)["'](?: xmlns=["'][^"']+["'])?>(.+)<\/svg>$/s;

export type FlagImage = { viewBox: string; markup: string };

export function parseFlag(
  countryCode: string,
  svg: string | undefined,
): FlagImage {
  const [, viewBox, markup] = svg?.match(FLAG_SVG) ?? [];
  if (!viewBox || !markup) {
    throw new Error(
      `No flag image is available for country code "${countryCode}"`,
    );
  }
  return { viewBox, markup };
}

/** The flag of a country, or undefined while the less common ones load. */
export function useFlagImage(countryCode: string): FlagImage | undefined {
  const flags = countryCode in COMMON_FLAGS ? COMMON_FLAGS : allFlags;
  const missing = !flags;
  const [, rerender] = useState(0);

  useEffect(() => {
    if (!missing) return;
    let mounted = true;
    loadAllFlags().then(
      () => mounted && rerender((count) => count + 1),
      (error: unknown) =>
        console.error(`Could not load the flag of "${countryCode}"`, error),
    );
    return () => {
      mounted = false;
    };
  }, [countryCode, missing]);

  return flags && parseFlag(countryCode, flags[countryCode]);
}
