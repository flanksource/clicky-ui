import { render, screen } from "@testing-library/react";
import * as packageFlags from "country-flag-icons/string/3x2";
import { describe, expect, it, vi } from "vitest";
import { CountryFlag } from "./CountryFlag";
import { loadAllFlags, parseFlag } from "./country-flags";
import { COMMON_FLAGS } from "./country-flags-common";
import { COUNTRY_OPTIONS } from "./country-options";

const flags = packageFlags as Record<string, string>;

describe("CountryFlag", () => {
  it("draws a common flag at once and loads the others on demand", async () => {
    render(
      <>
        <CountryFlag countryCode="ZA" />
        <CountryFlag countryCode="MQ" />
      </>,
    );
    const common = screen.getByRole("img", { name: "South Africa flag" });
    const other = screen.getByRole("img", { name: "Martinique flag" });

    expect(common.childElementCount).toBeGreaterThan(0);
    expect(other.childElementCount).toBe(0);
    await vi.waitFor(() => expect(other.childElementCount).toBeGreaterThan(0));
  });

  it("has a readable flag for every selectable country", async () => {
    const all = await loadAllFlags();
    for (const { code } of COUNTRY_OPTIONS) {
      expect(parseFlag(code, all[code]).viewBox, code).toMatch(
        /^[\d.]+( [\d.]+){3}$/,
      );
    }
  });

  it("ships common flags that match the installed package", () => {
    const codes = Object.keys(COMMON_FLAGS);

    expect(codes).toHaveLength(56);
    expect(COMMON_FLAGS).toEqual(
      Object.fromEntries(
        codes.map((code) => [code, flags[code]?.replaceAll('"', "'")]),
      ),
    );
  });
});
