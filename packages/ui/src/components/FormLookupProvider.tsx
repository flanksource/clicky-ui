import { useContext, useMemo, type ReactNode } from "react";
import type { LookupFetcher } from "./json-schema-form-types";
import { FormLookupContext } from "./form-lookup-context";

const NO_HANDLERS: ReadonlyMap<string, LookupFetcher> = new Map();

// `handlers` are per-url lookup handlers (FormExtension.lookups): a lookup whose
// `x-clicky-lookup.url` is registered goes to its handler, every other one to
// `fetcher`. A provider nested in another — a sub-form an extension renders —
// inherits the enclosing fetcher and handlers, overriding only what it sets.
export function FormLookupProvider({
  fetcher,
  handlers = NO_HANDLERS,
  children,
}: {
  fetcher?: LookupFetcher;
  handlers?: ReadonlyMap<string, LookupFetcher>;
  children: ReactNode;
}) {
  const parent = useContext(FormLookupContext);
  const value = useMemo(() => {
    const inherited = fetcher ?? parent.fetcher;
    return {
      ...(inherited ? { fetcher: inherited } : {}),
      handlers: handlers.size === 0 ? parent.handlers : new Map([...parent.handlers, ...handlers]),
    };
  }, [fetcher, handlers, parent]);
  return <FormLookupContext.Provider value={value}>{children}</FormLookupContext.Provider>;
}
