import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useChatRuntime } from "./use-chat-runtime";

it("discards selections when the host changes defaults and keeps runtime settings", () => {
  const props = {
    models: [],
    defaultModel: "chosen",
    defaultRuntime: { temperature: 0.2 },
  };
  const { result, rerender } = renderHook(useChatRuntime, {
    initialProps: props,
  });
  expect(result.current.body).toMatchObject({
    model: "chosen",
    temperature: 0.2,
  });
  act(() => result.current.handleRuntimeChange({ model: "picked" }));
  rerender(props);
  expect(result.current.body.model).toBe("picked");
  rerender({ ...props, defaultModel: "other" });
  rerender(props);
  expect(result.current.body.model).toBe("chosen");
});
