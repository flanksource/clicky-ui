import { describe, expect, it } from "vitest";
import { configureProfiles } from "../profileApi";
import { defaultSpanColumns, obsoleteSpanColumns } from "./spanColumns";

describe("canonical listing columns", () => {
  it("resets to schema defaults without requiring a sample and returns an independent draft", () => {
    configureProfiles({schema:{type:"object",properties:{spans:{type:"object","x-clicky-default-columns":[{name:"duration_ms",type:"duration",unit:"ms"}]}}}});
    const columns = defaultSpanColumns();
    expect(columns).toEqual([{name:"duration_ms",type:"duration",unit:"ms"}]);
    columns[0]!.label = "Edited";
    expect(defaultSpanColumns()[0]).not.toHaveProperty("label");
  });
  it("rejects raw fields and accepts normalized attribute paths", () => {
    const attribute = {name:"attributes.http.method",source:"_span_attributes",jsonpath:'$["http.method"]'};
    expect(obsoleteSpanColumns([{name:"spanID"},{...attribute,name:"Method"}],[{name:"span_id"},attribute])).toEqual(["spanID"]);
  });
  // Before a sample arrives, and for a sample whose spans lack the key, only the
  // canonical fields are available; an attribute path is still a normalized source.
  it.each([
    ["span attribute", {name:"attributes.db.operation",source:"_span_attributes",jsonpath:'$["db.operation"]'}],
    ["resource attribute", {name:"resource.host.name",source:"_resource",jsonpath:'$["host.name"]'}],
  ])("accepts a %s column the sample has not shown", (_, column) => {
    expect(obsoleteSpanColumns([column],[{name:"span_id"},{name:"service"}])).toEqual([]);
  });
  it("rejects an attribute source without a path into it", () => {
    expect(obsoleteSpanColumns([{name:"attrs",source:"_span_attributes"}],[{name:"span_id"}])).toEqual(["attrs"]);
  });
});
