import { afterEach, describe, expect, it, vi } from "vitest";
import { copyPropertyAction } from "./properties-copy";

const item = (value: unknown) => ({ key: "field", value });

describe("copyPropertyAction", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    { name: "a string verbatim", value: "linux", copied: "linux" },
    { name: "a number as its text", value: 42, copied: "42" },
    { name: "a structured value as indented JSON", value: { a: [1] }, copied: '{\n  "a": [\n    1\n  ]\n}' },
  ])("copies $name", ({ value, copied }) => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    copyPropertyAction().onClick("field", value, item(value));
    expect(writeText).toHaveBeenCalledWith(copied);
  });

  it("names the property in its label unless the caller labels it", () => {
    expect(copyPropertyAction().label("os.type", "linux", item("linux"))).toBe("Copy os.type");
    expect(copyPropertyAction({ label: () => "Copy type" }).label("os.type", "linux", item("linux"))).toBe("Copy type");
  });

  it("fails loudly where the browser offers no clipboard", () => {
    vi.stubGlobal("navigator", {});
    expect(() => copyPropertyAction().onClick("field", "x", item("x"))).toThrow("Clipboard is unavailable");
  });
});
