import { describe, expect, it } from "vitest";
import type { AISpecRuntimeValue } from "../SpecRuntimeEditor.model";
import {
  checkoutMode,
  workspaceIsolates,
  commitPhase,
  commitPhaseFromEntry,
  parseOptionalNumber,
  stashMode,
  withBudgetValue,
  withCheckoutMode,
  withCommitPhase,
  withOptionalRoot,
  withPermissionMode,
  withSandboxMode,
  withStashMode,
  withWorktreeMode,
  worktreeMode,
} from "./update";

const CHECKED_OUT: AISpecRuntimeValue = {
  setup: {
    checkout: {
      mode: "remote",
      url: "https://github.com/flanksource/clicky-ui.git",
      connection: "github",
      ref: "main",
      depth: 1,
      worktree: {
        mode: "new",
        prefix: "ai",
        base: "main",
        path: ".shell/worktrees/runtime",
        keep: true,
      },
      dirty: { stash: "all", since: "origin/main" },
    },
  },
};

describe("update helpers", () => {
  it("clears dependent checkout fields when switching modes", () => {
    const none = withCheckoutMode(CHECKED_OUT, "none");
    expect(none.setup?.checkout).toMatchObject({
      mode: "none",
      url: "",
      path: "",
      connection: "",
      ref: "",
      depth: 0,
    });

    const local = withCheckoutMode(CHECKED_OUT, "local");
    expect(local.setup?.checkout).toMatchObject({
      mode: "local",
      url: "",
      connection: "",
      ref: "main",
    });

    const remote = withCheckoutMode(
      { setup: { checkout: { mode: "local", path: "/repo" } } },
      "remote",
    );
    expect(remote.setup?.checkout).toMatchObject({ mode: "remote", path: "" });
  });

  it("clears worktree fields when switching modes", () => {
    const none = withWorktreeMode(CHECKED_OUT, "none");
    expect(none.setup?.checkout?.worktree).toEqual({
      mode: "none",
      prefix: "",
      base: "",
      path: "",
      keep: false,
    });

    const existing = withWorktreeMode(CHECKED_OUT, "existing");
    expect(existing.setup?.checkout?.worktree).toEqual({
      mode: "existing",
      prefix: "",
      base: "",
      path: ".shell/worktrees/runtime",
      keep: false,
    });
  });

  it("clears since only when stash resets to none", () => {
    const none = withStashMode(CHECKED_OUT, "none");
    expect(none.setup?.checkout?.dirty).toEqual({ stash: "none", since: "" });

    const staged = withStashMode(CHECKED_OUT, "staged");
    expect(staged.setup?.checkout?.dirty).toEqual({
      stash: "staged",
      since: "origin/main",
    });
  });

  it.each([
    { mode: "new" as const, worktree: { mode: "new" } },
    {
      mode: "existing" as const,
      worktree: { mode: "existing", prefix: "", base: "", keep: false },
    },
  ])(
    "defaults $mode worktrees to committing after each turn",
    ({ mode, worktree }) => {
      expect(
        withWorktreeMode({ mode: "cli", budget: { timeout: "30m" } }, mode),
      ).toEqual({
        mode: "cli",
        budget: { timeout: "30m" },
        setup: { checkout: { worktree } },
        workflow: { commits: [{ on: "turn" }] },
      });
    },
  );

  it.each(["new", "existing"] as const)(
    "preserves explicit commit choices when selecting a %s worktree",
    (mode) => {
      for (const commits of [
        [],
        [{ on: "run" as const, message: "Update configuration" }],
      ]) {
        const value: AISpecRuntimeValue = { workflow: { commits } };
        expect(withWorktreeMode(value, mode).workflow).toEqual({ commits });
        expect(value).toEqual({ workflow: { commits } });
      }
    },
  );

  it("leaves commit policy unset when selecting HEAD", () => {
    expect(withWorktreeMode({}, "none")).toEqual({
      setup: {
        checkout: {
          worktree: {
            mode: "none",
            prefix: "",
            base: "",
            path: "",
            keep: false,
          },
        },
      },
    });
  });

  it("derives segmented modes from partially-set specs", () => {
    expect(checkoutMode({})).toBe("none");
    expect(workspaceIsolates({ setup: { checkout: { mode: "", worktree: { mode: "" } } } })).toBe(false);
    expect(workspaceIsolates({ setup: { checkout: { path: "/repo" } } })).toBe(true);
    expect(checkoutMode({ setup: { checkout: { path: "/repo" } } })).toBe(
      "local",
    );
    expect(checkoutMode(CHECKED_OUT)).toBe("remote");
    expect(worktreeMode({})).toBe("none");
    expect(worktreeMode(CHECKED_OUT)).toBe("new");
    expect(stashMode({})).toBe("none");
    expect(stashMode(CHECKED_OUT)).toBe("all");
  });

  it("drops cleared budget and root values instead of keeping empties", () => {
    const value: AISpecRuntimeValue = {
      temperature: 0.2,
      budget: { cost: 0.5, maxTokens: 8000 },
    };
    expect(withBudgetValue(value, "cost", undefined).budget).toEqual({
      maxTokens: 8000,
    });
    expect(withBudgetValue(value, "timeout", "30m").budget).toEqual({
      cost: 0.5,
      maxTokens: 8000,
      timeout: "30m",
    });
    expect(
      withOptionalRoot(value, "temperature", undefined),
    ).not.toHaveProperty("temperature");
  });

  it("parses optional numbers with integer clamping", () => {
    expect(parseOptionalNumber("")).toBeUndefined();
    expect(parseOptionalNumber("abc")).toBeUndefined();
    expect(parseOptionalNumber("0.7")).toBe(0.7);
    expect(parseOptionalNumber("2.9", true)).toBe(2);
    expect(parseOptionalNumber("-3", true)).toBe(0);
  });

  it("sets and deletes permissions.mode without disturbing other permission fields", () => {
    const withTools: AISpecRuntimeValue = {
      permissions: { tools: { Read: "auto" } },
    };
    expect(withPermissionMode(withTools, "plan").permissions).toEqual({
      tools: { Read: "auto" },
      mode: "plan",
    });
    expect(
      withPermissionMode({ permissions: { mode: "plan" } }, undefined),
    ).not.toHaveProperty("permissions");
    expect(
      withPermissionMode(
        { permissions: { mode: "plan", tools: { Read: "auto" } } },
        undefined,
      ).permissions,
    ).toEqual({ tools: { Read: "auto" } });
  });

  it("drops the whole sandbox ref down to mode on a mode switch", () => {
    const value: AISpecRuntimeValue = {
      sandbox: {
        mode: "native",
        policy: { filesystem: { access: "read-only" } },
      },
    };
    expect(withSandboxMode(value, "docker").sandbox).toEqual({
      mode: "docker",
    });
  });

  it("derives a commit stanza's phase, defaulting an untagged entry to end of run", () => {
    expect(commitPhaseFromEntry(undefined)).toBe("run");
    expect(commitPhaseFromEntry({})).toBe("run");
    expect(commitPhaseFromEntry({ on: "turn" })).toBe("turn");
    expect(commitPhaseFromEntry({ on: "agent" })).toBe("agent");
    expect(commitPhaseFromEntry({ on: "run" })).toBe("run");
  });

  it("reads commitPhase as none only when no stanza is present", () => {
    expect(commitPhase({})).toBe("none");
    expect(commitPhase({ workflow: { commits: [] } })).toBe("none");
    expect(commitPhase({ workflow: { commits: [{ on: "turn" }] } })).toBe(
      "turn",
    );
    expect(commitPhase({ workflow: { commits: [{}] } })).toBe("run");
  });

  it("keeps withCommitPhase delta-only: never carries stage/gates into the value", () => {
    expect(withCommitPhase({}, "run")).toEqual({
      workflow: { commits: [{ on: "run" }] },
    });
    expect(withCommitPhase({}, "none")).toEqual({
      workflow: { commits: [] },
    });
    expect(
      withCommitPhase(
        { workflow: { commits: [{ on: "turn", message: "x" }] } },
        "run",
      ),
    ).toEqual({ workflow: { commits: [{ on: "run", message: "x" }] } });
  });
});
