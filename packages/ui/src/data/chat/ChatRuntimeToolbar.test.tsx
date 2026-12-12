import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { MOCK_MODELS } from "./Chat.fixtures";
import { ChatRuntimeToolbar } from "./ChatRuntimeToolbar";
import { PromptInput } from "./PromptInput";

const RUNTIME = {
  mode: "api",
  model: MOCK_MODELS[0]!.id,
  effort: "medium",
};

describe("ChatRuntimeToolbar narrow layout", () => {
  it("lets every flex ancestor between the runtime bar and the form shrink so the bar can collapse settings", () => {
    render(
      <PromptInput
        onSubmit={vi.fn()}
        enableAttachments
        toolbar={
          <ChatRuntimeToolbar
            models={MOCK_MODELS}
            runtime={RUNTIME}
            reasoningEfforts={["low", "medium", "high"]}
            onRuntimeChange={vi.fn()}
          />
        }
      />,
    );

    // A flex item defaults to min-width:auto (its max-content width), so one
    // ancestor without min-w-0 makes the bar measure at full width and clip.
    const barRoot = screen.getByRole("group", { name: "Runtime" })
      .parentElement as HTMLElement;
    const barSlot = barRoot.parentElement as HTMLElement;
    const toolbar = barSlot.parentElement as HTMLElement;
    const toolbarRow = toolbar.parentElement as HTMLElement;
    expect(barRoot).toHaveClass("min-w-0");
    expect(barSlot).toHaveClass("min-w-0");
    expect(toolbar).toHaveClass("min-w-0", "flex-1");
    expect(toolbarRow).toHaveClass("min-w-0");
  });

  it("sizes the bar slot to the full bar and wraps the context gauge instead of collapsing the bar", () => {
    render(
      <ChatRuntimeToolbar
        models={MOCK_MODELS}
        runtime={RUNTIME}
        reasoningEfforts={["low", "medium", "high"]}
        threadId="thread-1"
        onRuntimeChange={vi.fn()}
      />,
    );

    const barSlot = screen.getByRole("group", { name: "Runtime" })
      .parentElement!.parentElement as HTMLElement;
    const toolbar = barSlot.parentElement as HTMLElement;
    const gauge = screen.getByLabelText(/^Context/).closest(
      "div.ml-auto",
    ) as HTMLElement;
    // A zero basis would fit the bar beside the gauge at any width and force
    // it to collapse; content basis makes the gauge wrap to its own row first.
    expect(toolbar).toHaveClass("flex-wrap");
    expect(barSlot).toHaveClass("flex-auto");
    expect(barSlot).not.toHaveClass("flex-1");
    expect(gauge.parentElement).toBe(toolbar);
  });
});

describe("ChatRuntimeToolbar runtime options", () => {
  const renderToolbar = (
    props: Partial<ComponentProps<typeof ChatRuntimeToolbar>> = {},
  ) => {
    const handlers = {
      onRuntimeChange: vi.fn(),
      onPermissionModeChange: vi.fn(),
      onBudgetChange: vi.fn(),
    };
    render(
      <ChatRuntimeToolbar
        models={MOCK_MODELS}
        runtime={RUNTIME}
        reasoningEfforts={["low", "medium", "high"]}
        permissionMode="default"
        budget={{ cost: 2, maxTokens: 4096 }}
        {...handlers}
        {...props}
      />,
    );
    return handlers;
  };

  it("reports a permission mode choice without touching runtime or budget", () => {
    const handlers = renderToolbar();
    fireEvent.click(screen.getByTitle("Permission mode — Default"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Plan/ }));
    expect(handlers.onPermissionModeChange).toHaveBeenCalledExactlyOnceWith(
      "plan",
    );
    expect(handlers.onRuntimeChange).not.toHaveBeenCalled();
    expect(handlers.onBudgetChange).not.toHaveBeenCalled();
  });

  it("reports a cost choice as a budget that keeps the token cap", () => {
    const handlers = renderToolbar();
    fireEvent.click(screen.getByTitle("Budget — $2.00"));
    fireEvent.click(screen.getByRole("menuitem", { name: "$10.00" }));
    expect(handlers.onBudgetChange).toHaveBeenCalledExactlyOnceWith({
      cost: 10,
      maxTokens: 4096,
    });
    expect(handlers.onRuntimeChange).not.toHaveBeenCalled();
  });

  it("reports a max tokens choice as a budget that keeps the cost cap", () => {
    const handlers = renderToolbar();
    fireEvent.click(screen.getByTitle("Max tokens — 4,096"));
    fireEvent.click(screen.getByRole("menuitem", { name: "16,384" }));
    expect(handlers.onBudgetChange).toHaveBeenCalledExactlyOnceWith({
      cost: 2,
      maxTokens: 16384,
    });
    expect(handlers.onRuntimeChange).not.toHaveBeenCalled();
  });

  it("clears the token cap without dropping the cost cap", () => {
    const handlers = renderToolbar();
    fireEvent.click(screen.getByTitle("Max tokens — 4,096"));
    fireEvent.click(screen.getByRole("menuitem", { name: "No limit" }));
    expect(handlers.onBudgetChange).toHaveBeenCalledExactlyOnceWith({
      cost: 2,
    });
  });

  it("keeps permissions and limits editable while mode and model are locked", () => {
    const handlers = renderToolbar({ locked: true });
    fireEvent.click(screen.getByTitle("Permission mode — Default"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Bypass/ }));
    expect(handlers.onPermissionModeChange).toHaveBeenCalledExactlyOnceWith(
      "bypassPermissions",
    );
    fireEvent.click(screen.getByTitle("Max tokens — 4,096"));
    fireEvent.click(screen.getByRole("menuitem", { name: "8,192" }));
    expect(handlers.onBudgetChange).toHaveBeenCalledExactlyOnceWith({
      cost: 2,
      maxTokens: 8192,
    });
  });

  it.each([
    ["Tools & approvals…", "permissions"],
    ["Costs…", "costs"],
  ])("opens the %s entry on the %s tab", (label, tab) => {
    const onOpenToolPreferences = vi.fn();
    renderToolbar({ onOpenToolPreferences });
    fireEvent.click(screen.getByTitle("Runtime options"));
    fireEvent.click(screen.getByRole("menuitem", { name: label }));
    expect(onOpenToolPreferences).toHaveBeenCalledExactlyOnceWith(tab);
  });

  it("offers no preferences entries without an onOpenToolPreferences callback", () => {
    renderToolbar();
    fireEvent.click(screen.getByTitle("Runtime options"));
    expect(screen.queryByRole("menuitem", { name: "Costs…" })).toBeNull();
    expect(
      screen.queryByRole("menuitem", { name: "Tools & approvals…" }),
    ).toBeNull();
  });

  it("offers no permission or token controls without their change handlers", () => {
    renderToolbar({
      onPermissionModeChange: undefined,
      onBudgetChange: undefined,
    });
    expect(screen.queryByTitle(/^Permission mode/)).toBeNull();
    expect(screen.queryByTitle(/^Max tokens/)).toBeNull();
    expect(screen.queryByTitle(/^Budget/)).toBeNull();
  });
});
