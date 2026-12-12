import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ThemeProvider } from "../hooks/theme-provider";
import { useTheme } from "../hooks/use-theme";
import { useMonacoTheme } from "./theme-registry";

// ThemeProvider starts from the stored choice (its `defaultTheme` is ignored
// when nothing is stored, which in jsdom resolves to the light system theme).
const inTheme = (stored: "light" | "dark") => {
  window.localStorage.setItem("clicky-ui-theme", stored);
  return function Wrapper({ children }: { children: ReactNode }) {
    return <ThemeProvider>{children}</ThemeProvider>;
  };
};

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

describe("useMonacoTheme", () => {
  it.each([
    ["light", "vs"],
    ["dark", "vs-dark"],
  ] as const)("follows the clicky ThemeProvider (%s) when no theme is requested", (provided, expected) => {
    const { result } = renderHook(() => useMonacoTheme(), { wrapper: inTheme(provided) });

    expect(result.current).toBe(expected);
  });

  it("switches the default when the provider's theme changes, with no .dark class involved", () => {
    const { result } = renderHook(() => ({ monaco: useMonacoTheme(), theme: useTheme() }), { wrapper: inTheme("light") });
    expect(result.current.monaco).toBe("vs");

    act(() => result.current.theme.setTheme("dark"));

    expect([result.current.monaco, document.documentElement.classList.contains("dark")]).toEqual(["vs-dark", false]);
  });

  it("uses the theme an editor requests", () => {
    const { result } = renderHook(() => useMonacoTheme("formula-dark"), { wrapper: inTheme("light") });

    expect(result.current).toBe("formula-dark");
  });

  // Monaco's theme is global and @monaco-editor/react calls setTheme on every
  // mount, so an editor with no preference must not reset another's choice.
  it("keeps an editor with no theme on the theme another mounted editor asked for", () => {
    const wrapper = inTheme("light");
    const themed = renderHook(() => useMonacoTheme("formula-dark"), { wrapper });
    const plain = renderHook(() => useMonacoTheme(), { wrapper });

    expect([themed.result.current, plain.result.current]).toEqual(["formula-dark", "formula-dark"]);
  });

  it("falls back to the default for everyone once the themed editor unmounts", () => {
    const wrapper = inTheme("dark");
    const themed = renderHook(() => useMonacoTheme("formula-light"), { wrapper });
    const plain = renderHook(() => useMonacoTheme(), { wrapper });

    themed.unmount();

    expect(plain.result.current).toBe("vs-dark");
  });

  it("lets the most recently mounted request win and restores the earlier one when it leaves", () => {
    const wrapper = inTheme("light");
    const first = renderHook(() => useMonacoTheme("first"), { wrapper });
    const second = renderHook(() => useMonacoTheme("second"), { wrapper });
    expect([first.result.current, second.result.current]).toEqual(["second", "second"]);

    second.unmount();

    expect(first.result.current).toBe("first");
  });

  it("follows an editor whose requested theme changes", () => {
    const wrapper = inTheme("light");
    const { result, rerender } = renderHook(({ theme }) => useMonacoTheme(theme), { wrapper, initialProps: { theme: "formula-light" } });

    rerender({ theme: "formula-dark" });

    expect(result.current).toBe("formula-dark");
  });
});
