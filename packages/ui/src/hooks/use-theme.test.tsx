import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, render, renderHook } from "@testing-library/react";
import { useTheme } from "./use-theme";
import { ThemeProvider } from "./theme-provider";

function wrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider defaultTheme="light">{children}</ThemeProvider>;
}

describe("useTheme", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
  });

  it("applies the default theme to <html>", () => {
    render(
      <ThemeProvider defaultTheme="light">
        <span />
      </ThemeProvider>,
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("updates <html> and localStorage when setTheme is called", () => {
    const { result } = renderHook(() => useTheme(), { wrapper });

    act(() => result.current.setTheme("dark"));

    expect(result.current.theme).toBe("dark");
    expect(result.current.resolvedTheme).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem("clicky-ui-theme")).toBe("dark");
  });

  it("applies defaultTheme when storage is empty, even when the OS prefers the other scheme", () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => <ThemeProvider defaultTheme="dark">{children}</ThemeProvider>,
    });
    expect(result.current.theme).toBe("dark");
    expect(result.current.resolvedTheme).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("prefers a stored theme over defaultTheme", () => {
    window.localStorage.setItem("clicky-ui-theme", "dark");
    const { result } = renderHook(() => useTheme(), { wrapper });
    expect(result.current.theme).toBe("dark");
  });

  it("reads and writes the theme under a custom storageKey", () => {
    window.localStorage.setItem("custom-theme", "dark");
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }) => (
        <ThemeProvider defaultTheme="light" storageKey="custom-theme">
          {children}
        </ThemeProvider>
      ),
    });
    expect(result.current.theme).toBe("dark");
    act(() => result.current.setTheme("light"));
    expect(window.localStorage.getItem("custom-theme")).toBe("light");
  });

  it("throws when used outside <ThemeProvider>", () => {
    expect(() => renderHook(() => useTheme())).toThrow(/ThemeProvider/);
  });
});
