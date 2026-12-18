import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { JvmStackTrace } from "./JvmStackTrace";
import type { ParsedThreadFrame } from "./jvm-stacktrace";

function frame(overrides: Partial<ParsedThreadFrame>): ParsedThreadFrame {
  return {
    functionName: "com.example.App.run",
    displayName: "App.run",
    kind: "frame",
    runtime: false,
    nativeMethod: false,
    class: "com.example.App",
    method: "run",
    line: 42,
    location: "App.java:42",
    ...overrides,
  };
}

it("keeps locations and monitor annotations in compact stacks without repeating the class", () => {
  render(
    <JvmStackTrace
      compact
      frames={[
        frame({}),
        frame({ kind: "waiting_to_lock", functionName: "waiting to lock", annotationText: "monitor A" }),
      ]}
    />,
  );
  expect(screen.getByText("App.run")).toHaveAttribute("title", "com.example.App.run");
  expect(screen.queryByText("com.example.App")).not.toBeInTheDocument();
  expect(screen.getByText("App.java:42")).toBeInTheDocument();
  expect(screen.getByText("monitor A")).toBeInTheDocument();
});

it("preserves a frame's row when an earlier runtime frame is hidden", () => {
  const frames = [frame({ runtime: true, location: "App.java:41" }), frame({})];
  const { rerender } = render(<JvmStackTrace frames={frames} />);
  const location = screen.getByText("App.java:42");

  rerender(<JvmStackTrace frames={frames} hideRuntimeOnly />);

  expect(screen.getByText("App.java:42")).toBe(location);
});

describe("JvmStackTrace resolveSource", () => {
  it("renders inline source under a frame when the resolver returns a window", () => {
    const frames = [frame({})];
    render(
      <JvmStackTrace
        frames={frames}
        resolveSource={(f) =>
          f.class === "com.example.App" && f.line === 42
            ? { sourceLines: ["before", "boom", "after"], sourceLineNumbers: [41, 42, 43] }
            : undefined
        }
      />,
    );
    expect(screen.getByText("boom")).toBeInTheDocument();
    expect(screen.getByText("before")).toBeInTheDocument();
    expect(screen.getByText("after")).toBeInTheDocument();
    // The focal line (42) is marked with a ">" gutter prefix.
    expect(screen.getByText(/^>42$/)).toBeInTheDocument();
  });

  it("leaves frames untouched when the resolver returns undefined", () => {
    render(<JvmStackTrace frames={[frame({})]} resolveSource={() => undefined} />);
    expect(screen.queryByText("boom")).not.toBeInTheDocument();
    // Frame header still rendered.
    expect(screen.getByText("App.run")).toBeInTheDocument();
  });

  it("renders no source window without a resolver", () => {
    render(<JvmStackTrace frames={[frame({})]} />);
    expect(screen.getByText("App.run")).toBeInTheDocument();
    expect(screen.queryByText("boom")).not.toBeInTheDocument();
  });
});
