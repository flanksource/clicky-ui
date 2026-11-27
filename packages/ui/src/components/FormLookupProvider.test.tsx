import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormLookupProvider } from "./FormLookupProvider";
import { useLookupFetcher } from "./form-lookup-context";
import type { LookupDescriptor, LookupFetcher } from "./json-schema-form-types";

const outerFetcher: LookupFetcher = async () => ({ options: [] });
const innerFetcher: LookupFetcher = async () => ({ options: [] });
const outerHandler: LookupFetcher = async () => ({ options: [] });
const innerHandler: LookupFetcher = async () => ({ options: [] });

const outerUrl: LookupDescriptor = { url: "/outer", filter: "outer" };
const innerUrl: LookupDescriptor = { url: "/inner", filter: "inner" };

function resolved(nested: { fetcher?: LookupFetcher; handlers?: Map<string, LookupFetcher> }) {
  const seen: Record<string, LookupFetcher | undefined> = {};
  function Probe() {
    seen.host = useLookupFetcher();
    seen.outer = useLookupFetcher(outerUrl);
    seen.inner = useLookupFetcher(innerUrl);
    return null;
  }
  render(
    <FormLookupProvider fetcher={outerFetcher} handlers={new Map([["/outer", outerHandler]])}>
      <FormLookupProvider {...nested}>
        <Probe />
      </FormLookupProvider>
    </FormLookupProvider>,
  );
  return seen;
}

describe("FormLookupProvider", () => {
  // A nested JsonSchemaForm (an extension rendering a sub-form) provides its own
  // context; without inheriting, every lookup inside it loses the host fetcher.
  it("lets a nested form inherit the enclosing form's fetcher and handlers", () => {
    expect(resolved({ handlers: new Map() })).toEqual({
      host: outerFetcher,
      outer: outerHandler,
      inner: outerFetcher,
    });
  });

  it("lets a nested form override the fetcher and add handlers", () => {
    expect(resolved({ fetcher: innerFetcher, handlers: new Map([["/inner", innerHandler]]) })).toEqual({
      host: innerFetcher,
      outer: outerHandler,
      inner: innerHandler,
    });
  });
});
