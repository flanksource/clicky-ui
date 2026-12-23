import { useEffect, useState } from "react";

/** A module fetched with `import()` the first time something needs it, then held. */
export type LazyModule<T> = {
  /** The module if it has arrived, else undefined. */
  current: () => T | undefined;
  load: () => Promise<T>;
};

export function lazyModule<T>(name: string, importer: () => Promise<T>): LazyModule<T> {
  let loaded: T | undefined;
  let pending: Promise<T> | undefined;
  return {
    current: () => loaded,
    load: () => {
      pending ??= importer().then(
        (module) => (loaded = module),
        (cause: unknown) => {
          // Forget the failure so a later mount retries.
          pending = undefined;
          throw new Error(`clicky-ui: failed to load ${name}`, { cause });
        },
      );
      return pending;
    },
  };
}

/** Loads `source` on mount and re-renders when it arrives; already-loaded modules render at once. */
export function useLazyModule<T>(source: LazyModule<T>): {
  module: T | undefined;
  error: Error | undefined;
} {
  const [error, setError] = useState<Error>();
  const [, setArrived] = useState(false);
  const module = source.current();

  useEffect(() => {
    if (module) return;
    let mounted = true;
    source.load().then(
      () => {
        if (mounted) setArrived(true);
      },
      (reason: Error) => {
        console.error(reason);
        if (mounted) setError(reason);
      },
    );
    return () => {
      mounted = false;
    };
  }, [source, module]);

  return { module, error };
}
