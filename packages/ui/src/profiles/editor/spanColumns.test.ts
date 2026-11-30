import { describe, expect, it } from "vitest";
import { configureProfiles } from "../profileApi";
import { defaultSpanColumns } from "./spanColumns";

describe("canonical listing columns", () => {
  it("resets to schema defaults without requiring a sample and returns an independent draft", () => {
    configureProfiles({schema:{type:"object",properties:{spans:{type:"object","x-clicky-default-columns":[{name:"duration_ms",type:"duration",unit:"ms"}]}}}});
    const columns = defaultSpanColumns();
    expect(columns).toEqual([{name:"duration_ms",type:"duration",unit:"ms"}]);
    columns[0]!.label = "Edited";
    expect(defaultSpanColumns()[0]).not.toHaveProperty("label");
  });
});
