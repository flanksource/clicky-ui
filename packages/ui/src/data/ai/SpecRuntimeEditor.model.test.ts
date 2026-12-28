import { describe, expect, it } from "vitest";
import {
  SPEC_PERMISSION_MODES,
  buildAISpecRuntimePayload,
} from "./SpecRuntimeEditor.model";

describe("buildAISpecRuntimePayload", () => {
  it("compacts empty fields while preserving nested api spec values", () => {
    expect(
      buildAISpecRuntimePayload({
        model: " anthropic/claude-sonnet-4-5 ",
        id: "anthropic/claude-sonnet-4-5",
        mode: "api",
        temperature: 0,
        effort: "medium",
        noCache: true,
        fallbacks: [
          {
            model: " gpt-5-codex ",
            mode: " cli ",
            temperature: 0,
            effort: " low ",
            noCache: true,
          },
          { model: " " },
        ],
        sessionId: " sess-1 ",
        budget: {
          cost: 0.25,
          maxTokens: 4000,
          maxTurns: 3,
          timeout: "120s",
        },
        prompt: {
          system: "Be precise",
          schemaJSON:
            '{"type":"object","properties":{"ok":{"type":"boolean"}}}',
          schemaStrictness: "repair",
        },
        permissions: {
          presets: ["edit"],
          tools: {
            Read: "allow",
            Bash: "deny",
            WebSearch: "ask",
            Write: "auto",
          },
          mcp: {
            gavel: "disabled",
            ado: "disabled",
            servers: ["filesystem"],
          },
          plugins: { "/tmp/plugin": "disabled" },
          skills: { "/tmp/skills": "enabled" },
        },
        toolPolicy: [
          { group: "provider.read", policy: "allow" },
          { name: ["invoice_delete", " invoice_update "], policy: "ask" },
        ],
        memory: {
          bare: true,
        },
        sandbox: { mode: "native" },
        setup: {
          cwd: ".",
          baseDir: " .captain/workspaces ",
          dotenv: [".env", " .env.local "],
          envVars: [
            { name: " API_TOKEN ", valueFrom: " secret://captain/token " },
            { name: " CONFIG_VALUE ", valueFrom: "configmap://app/config" },
            { name: " OP_TOKEN ", valueFrom: "op://runtime/api/token" },
            { name: " STATIC_VALUE ", value: " inline " },
            { name: "EMPTY" },
            { name: " ", value: "ignored" },
          ],
          connections: {
            fromConfigItem: "shared-cloud",
            serviceAccount: true,
          },
          checkout: {
            mode: "remote",
            url: " https://github.com/flanksource/clicky-ui.git ",
            path: " /local/path ",
            connection: " github ",
            ref: " main ",
            depth: 1.9,
            since: " origin/main ",
            worktree: {
              mode: "new",
              prefix: " ai ",
              base: " origin/main ",
              path: " .shell/worktrees/spec-runtime ",
              keep: true,
              uncommitted: "clone",
              ignored: "skip",
            },
            dirty: {
              stash: "all",
              since: " origin/main ",
            },
          },
        },
      }),
    ).toEqual({
      spec: {
        model: "anthropic/claude-sonnet-4-5",
        id: "anthropic/claude-sonnet-4-5",
        mode: "api",
        temperature: 0,
        effort: "medium",
        noCache: true,
        fallbacks: [
          {
            model: "gpt-5-codex",
            mode: "cli",
            temperature: 0,
            effort: "low",
            noCache: true,
          },
        ],
        sessionId: "sess-1",
        budget: {
          cost: 0.25,
          maxTokens: 4000,
          maxTurns: 3,
          timeout: "120s",
        },
        prompt: {
          system: "Be precise",
          schemaJSON: {
            type: "object",
            properties: { ok: { type: "boolean" } },
          },
          schemaStrictness: "repair",
        },
        permissions: {
          presets: ["edit"],
          tools: {
            Read: "allow",
            Bash: "deny",
            WebSearch: "ask",
            Write: "auto",
          },
          mcp: {
            gavel: "disabled",
            ado: "disabled",
            servers: ["filesystem"],
          },
          plugins: { "/tmp/plugin": "disabled" },
          skills: { "/tmp/skills": "enabled" },
        },
        toolPolicy: [
          { group: ["provider.read"], policy: "allow" },
          { name: ["invoice_delete", "invoice_update"], policy: "ask" },
        ],
        memory: {
          bare: true,
        },
        sandbox: "native",
        setup: {
          cwd: ".",
          baseDir: ".captain/workspaces",
          dotenv: [".env", ".env.local"],
          envVars: [
            {
              name: "API_TOKEN",
              valueFrom: { secretKeyRef: { name: "captain", key: "token" } },
            },
            {
              name: "CONFIG_VALUE",
              valueFrom: { configMapKeyRef: { name: "app", key: "config" } },
            },
            {
              name: "OP_TOKEN",
              valueFrom: { onePassword: "op://runtime/api/token" },
            },
            { name: "STATIC_VALUE", value: "inline" },
          ],
          connections: {
            fromConfigItem: "shared-cloud",
            serviceAccount: true,
          },
          checkout: {
            mode: "remote",
            url: "https://github.com/flanksource/clicky-ui.git",
            path: "/local/path",
            connection: "github",
            ref: "main",
            depth: 1,
            since: "origin/main",
            worktree: {
              mode: "new",
              prefix: "ai",
              base: "origin/main",
              path: ".shell/worktrees/spec-runtime",
              keep: true,
              uncommitted: "clone",
              ignored: "skip",
            },
            dirty: {
              stash: "all",
              since: "origin/main",
            },
          },
        },
      },
    });
  });

  it("emits an oidc reference as the structured valueFrom, and keeps one that is already structured", () => {
    const oidc = {
      identity: { audience: "https://sts.acme.dev", gcp: {} },
      exchange: { issuer: "https://sts.acme.dev", scopes: ["read", "write"] },
    };
    const emitted = {
      spec: { setup: { envVars: [{ name: "TOKEN", valueFrom: { oidc } }] } },
    };
    expect(
      buildAISpecRuntimePayload({
        setup: {
          envVars: [
            {
              name: "TOKEN",
              valueFrom:
                "oidc://gcp?identity_audience=https%3A%2F%2Fsts.acme.dev&issuer=https%3A%2F%2Fsts.acme.dev&scope=read+write&target=exchange",
            },
          ],
        },
      }),
    ).toEqual(emitted);
    expect(
      buildAISpecRuntimePayload({
        setup: { envVars: [{ name: "TOKEN", valueFrom: { oidc } }] },
      }),
    ).toEqual(emitted);
  });

  it("drops an incomplete oidc reference, as it does an incomplete secret one", () => {
    expect(
      buildAISpecRuntimePayload({
        setup: {
          envVars: [
            {
              name: "TOKEN",
              valueFrom: "oidc://serviceaccount?target=exchange",
            },
          ],
        },
      }),
    ).toEqual({});
  });

  it("only emits keep for new worktrees", () => {
    expect(
      buildAISpecRuntimePayload({
        setup: {
          checkout: {
            worktree: {
              mode: "existing",
              path: ".shell/worktrees/existing",
              keep: true,
            },
          },
        },
      }),
    ).toEqual({
      spec: {
        setup: {
          checkout: {
            worktree: {
              mode: "existing",
              path: ".shell/worktrees/existing",
            },
          },
        },
      },
    });
  });

  it("accepts legacy tool/plugin/skill inputs and emits policy maps", () => {
    expect(
      buildAISpecRuntimePayload({
        permissions: {
          tools: {
            allow: ["Read"],
            deny: ["Bash"],
            modes: {
              Edit: "ask",
              Write: "enabled",
            },
          },
          plugins: ["/tmp/plugin"],
        },
        memory: {
          skills: ["/tmp/skills"],
        },
      }),
    ).toEqual({
      spec: {
        permissions: {
          tools: {
            Read: "allow",
            Bash: "deny",
            Edit: "ask",
            Write: "auto",
          },
          plugins: { "/tmp/plugin": "enabled" },
          skills: { "/tmp/skills": "enabled" },
        },
      },
    });
  });

  it("does not emit legacy skipSkills memory flags", () => {
    expect(
      buildAISpecRuntimePayload({
        memory: {
          skipSkills: true,
          skipHooks: true,
        },
      }),
    ).toEqual({
      spec: {
        memory: {
          skipHooks: true,
        },
      },
    });
  });

  it("passes cliArgs through and drops empty maps", () => {
    const cliArgs = { sandbox: "workspace-write", config: ["a=b"] };
    expect(buildAISpecRuntimePayload({ cliArgs })).toEqual({
      spec: { cliArgs },
    });
    expect(buildAISpecRuntimePayload({ cliArgs: {} })).toEqual({});
  });

  it("emits the dontAsk permission mode under permissions", () => {
    expect(SPEC_PERMISSION_MODES).toContain("dontAsk");
    expect(
      buildAISpecRuntimePayload({
        permissions: { mode: "dontAsk" },
      }),
    ).toEqual({ spec: { permissions: { mode: "dontAsk" } } });
  });

  it("rejects a legacy sandbox.approval instead of loading it silently", () => {
    // Captain's SandboxRef has no Approval field and decodes with
    // DisallowUnknownFields, so a saved value here must fail loudly at
    // compaction rather than round-trip and blow up as "unknown field" later.
    expect(() =>
      buildAISpecRuntimePayload({
        sandbox: { mode: "native", approval: "dontAsk" } as never,
      }),
    ).toThrow("sandbox.approval was removed; use permissions.mode");
  });

  it("rejects an unknown permissions.mode instead of passing it through", () => {
    expect(() =>
      buildAISpecRuntimePayload({
        permissions: { mode: "bogus" as never },
      }),
    ).toThrow('permissions.mode "bogus" is invalid');
  });

  it("omits empty setup and verify fields while preserving explicit Never", () => {
    expect(
      buildAISpecRuntimePayload({
        setup: {
          cwd: "",
          baseDir: "",
          dotenv: [""],
          envVars: [{ name: "EMPTY" }],
          checkout: {
            mode: "none",
            depth: 0,
            worktree: { mode: "none", keep: false },
            dirty: { stash: "none" },
          },
        },
        workflow: {
          verify: { fixture: "", scope: "", maxIterations: 0 },
          commits: [],
        },
      }),
    ).toEqual({ spec: { workflow: { commits: [] } } });
  });

  it("emits the verify and commit workflow into the spec", () => {
    expect(
      buildAISpecRuntimePayload({
        workflow: {
          verify: {
            fixture: " ## Acceptance\n- works ",
            scope: "changed",
            maxIterations: 2.9,
          },
          commits: [
            {
              on: "turn",
              message: " Apply AI changes ",
              squash: false,
              dryRun: false,
            },
          ],
        },
      }),
    ).toEqual({
      spec: {
        workflow: {
          verify: {
            fixture: "## Acceptance\n- works",
            scope: "changed",
            maxIterations: 2,
          },
          // squash survives as false — it is the instruction to keep the fixup
          // chain, unlike dryRun where absent and false mean the same thing.
          commits: [{ on: "turn", message: "Apply AI changes", squash: false }],
        },
      },
    });
  });

  // A stanza carrying nothing but defaults is still an instruction to commit, so
  // it must survive compaction; only an empty list means "commit nothing".
  it("keeps a defaults-only commit stanza", () => {
    expect(buildAISpecRuntimePayload({ workflow: { commits: [{}] } })).toEqual({
      spec: { workflow: { commits: [{}] } },
    });
  });

  it("drops fields that are not owned by the editor surface", () => {
    expect(
      buildAISpecRuntimePayload({
        prompt: {
          user: "hi",
          source: "demo.prompt",
          metadata: { owner: "captain" },
        },
        setup: {
          checkout: {
            dirty: {
              stash: "all",
              staged: true,
              unstaged: true,
              untracked: true,
            },
          },
        },
        workflow: {
          verify: {
            unknownField: "nope",
            fixture: "- [ ] passes",
          },
          commits: [{ on: "run", keepWorktree: true }],
        },
      } as any),
    ).toEqual({
      spec: {
        prompt: { user: "hi" },
        setup: { checkout: { dirty: { stash: "all" } } },
        workflow: {
          verify: { fixture: "- [ ] passes" },
          commits: [{ on: "run" }],
        },
      },
    });
  });

  it("round-trips verify commands and prompts, trimming and de-duplicating each list", () => {
    expect(
      buildAISpecRuntimePayload({
        workflow: {
          verify: {
            fixture: "- [ ] passes",
            commands: [" pnpm test ", "pnpm lint", "pnpm test"],
            prompts: [" review.prompt ", ""],
          },
        },
      }),
    ).toEqual({
      spec: {
        workflow: {
          verify: {
            fixture: "- [ ] passes",
            commands: ["pnpm test", "pnpm lint"],
            prompts: ["review.prompt"],
          },
        },
      },
    });
  });

  it("omits empty commands/prompts lists from the compacted verify stanza", () => {
    expect(
      buildAISpecRuntimePayload({
        workflow: { verify: { commands: [""], prompts: [] } },
      }),
    ).toEqual({});
  });
});
