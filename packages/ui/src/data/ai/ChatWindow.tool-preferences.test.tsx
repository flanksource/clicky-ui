import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatWindowLayer } from "./ChatWindow";
import { ChatWindowManagerProvider } from "./ChatWindowManager";
import { ToolPreferences, type ToolMeta } from "./ToolPreferences";
import { MOCK_MODELS, mockChatTransport } from "../chat/Chat.fixtures";
import {
  CHAT_WINDOW_TEST_TOOLS,
  OpenChatWindowOnMount,
  installMemoryStorage,
} from "./ChatWindow.test-utils";

beforeEach(() => installMemoryStorage());

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("ChatWindow tool approval default", () => {
  it('defaults every provided tool to "Ask" so calls pause for approval', async () => {
    render(
      <ChatWindowManagerProvider storageId="approval">
        <OpenChatWindowOnMount>
          <ChatWindowLayer
            sessionsApi={null}
            tools={CHAT_WINDOW_TEST_TOOLS}
            chat={{ modelsApi: null, transport: mockChatTransport() }}
          />
        </OpenChatWindowOnMount>
      </ChatWindowManagerProvider>,
    );

    await screen.findByTestId("tool-preferences-btn");
    await waitFor(() =>
      expect(document.querySelector(".react-draggable")).not.toBeNull(),
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));
    await screen.findByRole("button", { name: "Collapse Tools" });

    for (const tool of CHAT_WINDOW_TEST_TOOLS) {
      const row = screen.getByTitle(tool.name);
      expect(within(row).getByText(tool.label)).toBeInTheDocument();
      expect(within(row).getByText("Ask")).toBeInTheDocument();
    }
    expect(screen.queryByText("Auto")).toBeNull();
  });

  it("can default provided tools to Auto when the backend owns approval policy", async () => {
    render(
      <ChatWindowManagerProvider storageId="approval-auto">
        <OpenChatWindowOnMount>
          <ChatWindowLayer
            sessionsApi={null}
            tools={CHAT_WINDOW_TEST_TOOLS}
            defaultToolPolicy="auto"
            chat={{ modelsApi: null, transport: mockChatTransport() }}
          />
        </OpenChatWindowOnMount>
      </ChatWindowManagerProvider>,
    );

    await screen.findByTestId("tool-preferences-btn");
    await waitFor(() =>
      expect(document.querySelector(".react-draggable")).not.toBeNull(),
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));
    await screen.findByRole("button", { name: "Collapse Tools" });

    for (const tool of CHAT_WINDOW_TEST_TOOLS) {
      const row = screen.getByTitle(tool.name);
      expect(within(row).getByText(tool.label)).toBeInTheDocument();
      expect(within(row).getByText("Auto")).toBeInTheDocument();
    }
    expect(screen.queryByText("Ask")).toBeNull();
  });

  it("shows individual tools and lets group headers toggle the group", async () => {
    const groupedTools: ToolMeta[] = [
      {
        name: "xero_accounts_list",
        label: "List Xero accounts",
        group: "Xero Read",
        preferenceKey: "Xero Read",
        defaultPermission: "deny",
      },
      {
        name: "xero_contacts_list",
        label: "List Xero contacts",
        group: "Xero Read",
        preferenceKey: "Xero Read",
        defaultPermission: "deny",
      },
      {
        name: "sync",
        label: "Sync",
        group: "Admin Write",
        preferenceKey: "Admin Write",
        defaultPermission: "ask",
      },
    ];

    render(
      <ChatWindowManagerProvider storageId="approval-groups">
        <OpenChatWindowOnMount>
          <ChatWindowLayer
            sessionsApi={null}
            tools={groupedTools}
            chat={{ modelsApi: null, transport: mockChatTransport() }}
          />
        </OpenChatWindowOnMount>
      </ChatWindowManagerProvider>,
    );

    await screen.findByTestId("tool-preferences-btn");
    await waitFor(() =>
      expect(document.querySelector(".react-draggable")).not.toBeNull(),
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));

    expect(await screen.findByText("Xero Read")).toBeInTheDocument();
    expect(screen.getByText("Admin Write")).toBeInTheDocument();
    expect(screen.getByText("List Xero accounts")).toBeInTheDocument();
    expect(screen.getByText("List Xero contacts")).toBeInTheDocument();
    expect(screen.getAllByText("Off").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ask").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Collapse Xero Read" }));
    expect(screen.queryByText("List Xero accounts")).toBeNull();
    const groupToggle = screen.getByRole("button", {
      name: "Toggle Xero Read group",
    });
    fireEvent.click(within(groupToggle).getByText("Off"));
    expect(screen.getAllByText("On").length).toBeGreaterThan(0);
  });

  it("advanced permissions tab is the tool browser with click-to-toggle badges", async () => {
    const groupedTools: ToolMeta[] = [
      {
        name: "xero_accounts_list",
        label: "List Xero accounts",
        group: "Xero Read",
        preferenceKey: "Xero Read",
        defaultPermission: "deny",
        description: "List accounts from Xero",
      },
      {
        name: "xero_contacts_list",
        label: "List Xero contacts",
        group: "Xero Read",
        preferenceKey: "Xero Read",
        defaultPermission: "deny",
        description: "List contacts from Xero",
      },
      {
        name: "sync_xero",
        label: "Sync Xero",
        group: "Admin Write",
        preferenceKey: "Admin Write",
        defaultPermission: "ask",
        description: "Synchronize Xero data",
      },
    ];
    const onRule = vi.fn();

    render(
      <ToolPreferences
        tools={groupedTools}
        value={{ xero_accounts_list: "deny", xero_contacts_list: "deny" }}
        onRule={onRule}
      />,
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));
    fireEvent.click(await screen.findByText("Advanced"));

    const dialog = await screen.findByRole("dialog", {
      name: "Advanced Chat Settings",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /permissions/i }),
    );
    expect(
      within(dialog).getByPlaceholderText("Search tools"),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("checkbox")).toBeNull();
    expect(
      within(dialog).queryByRole("button", { name: /browser/i }),
    ).toBeNull();

    // A row toggle names the tool; the group header names the group. Which
    // control was used is what travels, so a group toggle keeps applying to
    // members the catalog gains later instead of freezing today's list.
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Toggle List Xero accounts" }),
    );
    expect(onRule).toHaveBeenCalledWith({
      name: "xero_accounts_list",
      policy: "allow",
    });

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Toggle Xero Read group" }),
    );
    expect(onRule).toHaveBeenLastCalledWith({
      group: "Xero Read",
      policy: "allow",
    });
  });

  it("advanced config edits Claude permission modes and cost in the runtime bar", async () => {
    const onPermissionModeChange = vi.fn();
    const onBudgetChange = vi.fn();

    render(
      <ToolPreferences
        tools={[]}
        value={{}}
        onRule={vi.fn()}
        permissionMode="default"
        onPermissionModeChange={onPermissionModeChange}
        budget={{ maxTokens: 4096 }}
        onBudgetChange={onBudgetChange}
      />,
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));
    fireEvent.click(await screen.findByText("Advanced"));
    const dialog = await screen.findByRole("dialog", {
      name: "Advanced Chat Settings",
    });
    expect(within(dialog).queryByText("Usage (last turn)")).toBeNull();

    fireEvent.click(within(dialog).getByTitle("Runtime options"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Permission mode" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /Bypass/ }));
    expect(onPermissionModeChange).toHaveBeenCalledWith("bypassPermissions");

    fireEvent.click(within(dialog).getByTitle("Runtime options"));
    fireEvent.click(screen.getByRole("menuitem", { name: "Budget" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "$5.00" }));
    expect(onBudgetChange).toHaveBeenLastCalledWith({
      maxTokens: 4096,
      cost: 5,
    });
  });

  it("keeps unavailable entries out of RuntimeBar", async () => {
    render(
      <ToolPreferences
        tools={[]}
        value={{}}
        onRule={vi.fn()}
        models={[
          {
            id: "claude-opus",
            provider: "claude-agent",
            label: "Claude Opus",
            configured: false,
            reasoning: true,
            runtime: { backend: "claude-agent", model: "claude-opus" },
            availability: {
              state: "not_authenticated",
              reason: "Claude Agent is installed but not authenticated.",
              remediation: "Authenticate with `claude login`, then refresh.",
            },
          },
        ]}
        runtime={{ backend: "claude-agent" }}
        runtimeFamilies={[
          {
            id: "claude",
            label: "Claude",
            provider: "claude-agent",
            modes: [
              {
                id: "agent",
                label: "Agent",
                backend: "claude-agent",
                title: "Claude Agent",
              },
              {
                id: "cmux",
                label: "cmux",
                backend: "claude-cmux",
                availability: {
                  state: "missing_executable",
                  reason: "`cmux` was not found on PATH.",
                  remediation: "Install Claude cmux, then refresh.",
                },
              },
            ],
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));
    fireEvent.click(await screen.findByText("Advanced"));
    const dialog = await screen.findByRole("dialog", {
      name: "Advanced Chat Settings",
    });

    fireEvent.click(within(dialog).getByTitle("Model — unspecified"));
    expect(screen.getByRole("listbox", { name: "Model" })).toBeInTheDocument();
    expect(
      screen.queryByRole("option", { name: /Claude Opus/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByTitle("Model — unspecified"));

    fireEvent.click(within(dialog).getByTitle("Runtime mode — Agent"));
    expect(screen.getByRole("menuitem", { name: "Agent" })).toBeInTheDocument();
    expect(
      screen.queryByRole("menuitem", { name: /cmux/ }),
    ).not.toBeInTheDocument();
  });

  it("advanced tool browser renders generated input schemas", async () => {
    render(
      <ToolPreferences
        tools={[
          {
            name: "search_docs",
            label: "Search docs",
            source: "mcp",
            server: "docs",
            inputSchema: {
              type: "object",
              properties: {
                query: { type: "string", description: "Search query" },
              },
              required: ["query"],
            },
            hints: ["Quote exact phrases for narrower results."],
          },
        ]}
        value={{}}
        onRule={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));
    fireEvent.click(await screen.findByText("Advanced"));
    const dialog = await screen.findByRole("dialog", {
      name: "Advanced Chat Settings",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /permissions/i }),
    );

    await waitFor(() =>
      expect(within(dialog).getAllByText("search_docs").length).toBeGreaterThan(
        0,
      ),
    );
    expect(within(dialog).getAllByText("Search docs").length).toBeGreaterThan(
      0,
    );
    expect(within(dialog).getByText("Hints")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Quote exact phrases for narrower results."),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("query")).toBeInTheDocument();
    expect(within(dialog).getByText("Search query")).toBeInTheDocument();
  });

  it("normalizes fetched catalog strictness and annotations for the tool browser", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              tools: [
                {
                  name: "backend_search",
                  label: "Backend search",
                  parent: "Knowledge",
                  entity: "docs",
                  strict: true,
                  annotations: {
                    title: "Backend search title",
                    readOnlyHint: true,
                    idempotentHint: true,
                  },
                  inputSchema: {
                    type: "object",
                    properties: {
                      query: { type: "string", description: "Backend query" },
                    },
                    additionalProperties: false,
                  },
                },
              ],
            }),
        }),
      ),
    );

    render(
      <ChatWindowManagerProvider storageId="fetched-tools">
        <OpenChatWindowOnMount>
          <ChatWindowLayer
            sessionsApi={null}
            chat={{ modelsApi: null, transport: mockChatTransport() }}
          />
        </OpenChatWindowOnMount>
      </ChatWindowManagerProvider>,
    );

    await screen.findByTestId("tool-preferences-btn");
    await waitFor(() =>
      expect(document.querySelector(".react-draggable")).not.toBeNull(),
    );

    fireEvent.click(screen.getByTestId("tool-preferences-btn"));
    fireEvent.click(await screen.findByText("Advanced"));
    const dialog = await screen.findByRole("dialog", {
      name: "Advanced Chat Settings",
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: /permissions/i }),
    );

    await waitFor(() =>
      expect(
        within(dialog).getAllByText("backend_search").length,
      ).toBeGreaterThan(0),
    );
    expect(within(dialog).getAllByText("Knowledge").length).toBeGreaterThan(0);
    expect(within(dialog).getAllByText("readOnlyHint").length).toBeGreaterThan(
      0,
    );
    expect(
      within(dialog).getAllByText("idempotentHint").length,
    ).toBeGreaterThan(0);
    expect(within(dialog).getAllByText("Strict").length).toBeGreaterThan(0);
  });

  it.each(["Tools & approvals…", "Costs…"])(
    "opens the Advanced dialog from the runtime bar's %s entry on its tab, not on config",
    async (entry) => {
      const configLabel = "Advanced runtime";
      render(
        <ChatWindowManagerProvider storageId="bar-open-tab">
          <OpenChatWindowOnMount>
            <ChatWindowLayer
              sessionsApi={null}
              tools={CHAT_WINDOW_TEST_TOOLS}
              chat={{
                models: MOCK_MODELS,
                modelsApi: null,
                transport: mockChatTransport(),
              }}
            />
          </OpenChatWindowOnMount>
        </ChatWindowManagerProvider>,
      );

      await waitFor(() =>
        expect(document.querySelector(".react-draggable")).not.toBeNull(),
      );
      fireEvent.click(await screen.findByTitle("Runtime options"));
      fireEvent.click(screen.getByRole("menuitem", { name: entry }));
      const dialog = await screen.findByRole("dialog", {
        name: "Advanced Chat Settings",
      });
      expect(
        within(dialog).queryByRole("group", { name: configLabel }),
      ).toBeNull();

      fireEvent.click(within(dialog).getByRole("button", { name: /config/i }));
      expect(
        within(dialog).getByRole("group", { name: configLabel }),
      ).toBeInTheDocument();
    },
  );
});
