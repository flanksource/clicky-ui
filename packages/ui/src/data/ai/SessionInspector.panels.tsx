import type { ReactNode } from "react";
import { CodeBlock } from "../CodeBlock";
import { KeyValueList, type KeyValueListItem } from "../KeyValueList";
import {
  compactTokens,
  costTotal,
  formatCost,
  tokenTotal,
} from "./session-cost";
import { durationLabel, formatDate } from "./SessionInspector.model";
import { SessionFilesPanel } from "./SessionInspector.files";
import { SessionPlanPanel } from "./SessionInspector.plan";
import { SessionVerificationPanel } from "./SessionInspector.verification";
import {
  SessionApprovalsPanel,
  type ApprovalResolveHandler,
} from "./SessionInspector.approvals";
import { EmptyState } from "./SessionInspector.panel-parts";
import { kv, muted } from "./SessionInspector.panel-values";
import type { SessionInput } from "./SessionViewer.model";
import type {
  SessionCost,
  SessionHealth,
  SessionHookState,
  SessionLiveProcess,
  SessionUsage,
  UnifiedSessionInput,
} from "./SessionViewer.unified";
import type { SessionInspectorTab } from "./SessionInspector";

export function SessionInspectorPanel({
  tab,
  detail,
  session,
  onPlanChange,
  onResolveApproval,
}: {
  tab: SessionInspectorTab;
  detail: UnifiedSessionInput | undefined;
  session: SessionInput;
  onPlanChange?: (content: string) => void;
  onResolveApproval?: ApprovalResolveHandler;
}) {
  switch (tab) {
    case "output":
      return <StructuredOutputPanel value={detail?.structuredOutput} />;
    case "verification":
      return <SessionVerificationPanel verifications={detail?.verifications} />;
    case "files":
      return <SessionFilesPanel files={detail?.files} />;
    case "plan":
      return (
        <SessionPlanPanel
          plan={detail?.plan}
          {...(onPlanChange ? { onChange: onPlanChange } : {})}
        />
      );
    case "approvals":
      return (
        <SessionApprovalsPanel
          approvals={detail?.approvals}
          requests={detail?.requests}
          {...(onResolveApproval ? { onResolve: onResolveApproval } : {})}
        />
      );
    case "costs":
      return (
        <CostsPanel
          usage={detail?.usage}
          cost={detail?.cost}
          toolCosts={detail?.toolCosts}
        />
      );
    case "metadata":
      return <MetadataPanel session={detail} />;
    case "raw":
      return <RawPanel value={detail ?? session} />;
    default:
      return null;
  }
}

function StructuredOutputPanel({ value }: { value: unknown }) {
  if (value === undefined || value === null)
    return <EmptyState>No structured output.</EmptyState>;
  return (
    <CodeBlock
      language="json"
      source={jsonSource(value)}
      copyable
      jsonDefaultOpenDepth={3}
    />
  );
}

function CostsPanel({
  usage,
  cost,
  toolCosts,
}: {
  usage: SessionUsage | undefined;
  cost: SessionCost | undefined;
  toolCosts: SessionCost[] | undefined;
}) {
  if (!usage && !cost && !toolCosts?.length)
    return <EmptyState>No cost metadata.</EmptyState>;
  return (
    <div className="space-y-density-4">
      <KeyValueList
        items={[
          kv("Tokens", usageLabel(usage ?? cost)),
          kv("Cost", costLabel(cost)),
          kv("Input", compactTokens((usage ?? cost)?.inputTokens)),
          kv("Output", compactTokens((usage ?? cost)?.outputTokens)),
          kv("Reasoning", compactTokens((usage ?? cost)?.reasoningTokens)),
          kv("Cache Read", compactTokens((usage ?? cost)?.cacheReadTokens)),
          kv("Cache Write", compactTokens((usage ?? cost)?.cacheWriteTokens)),
        ]}
      />
      {toolCosts?.length ? <CostBreakdown costs={toolCosts} /> : null}
    </div>
  );
}

function CostBreakdown({ costs }: { costs: SessionCost[] }) {
  return (
    <div className="overflow-auto rounded-md border border-border">
      <table className="w-full min-w-[560px] border-collapse text-left text-sm">
        <thead className="bg-muted/60 text-xs text-muted-foreground">
          <tr>
            <Th>Model</Th>
            <Th>Tokens</Th>
            <Th>Input</Th>
            <Th>Output</Th>
            <Th>Cache</Th>
            <Th>Cost</Th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {costs.map((entry, index) => (
            <tr key={`${entry.model || "model"}-${index}`}>
              <Td>{entry.model || muted("unknown")}</Td>
              <Td>{compactTokens(tokenTotal(entry))}</Td>
              <Td>{compactTokens(entry.inputTokens)}</Td>
              <Td>{compactTokens(entry.outputTokens)}</Td>
              <Td>
                {compactTokens(
                  (entry.cacheReadTokens ?? 0) + (entry.cacheWriteTokens ?? 0),
                )}
              </Td>
              <Td>{costLabel(entry)}</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetadataPanel({
  session,
}: {
  session: UnifiedSessionInput | undefined;
}) {
  if (!session) return <EmptyState>No unified session metadata.</EmptyState>;
  const identity: KeyValueListItem[] = [
    kv("ID", session.id),
    kv("Source", session.source),
    kv("Project", session.project),
    kv("CWD", session.cwd),
    kv("History", session.historyFile),
    kv("Model", session.model),
    kv("Provider", session.provider),
    kv("Mode", session.modelMode),
    kv("Effort", session.reasoningEffort),
    kv("Version", session.version),
    kv("Git", gitLabel(session.git)),
    kv("Started", formatDate(session.startedAt)),
    kv("Ended", formatDate(session.endedAt)),
    kv("Duration", durationLabel(session.startedAt, session.endedAt)),
    kv("Live", liveLabel(session.live)),
    kv("Health", healthLabel(session.health)),
  ];
  return (
    <div className="space-y-density-4">
      <KeyValueList items={identity} />
      <JsonSection title="Capabilities" value={session.capabilities} />
      <JsonSection title="Context" value={session.context} />
      <JsonSection title="Budget" value={session.budget} />
      <JsonSection title="Events" value={session.events} />
      <JsonSection title="Prompt" value={session.prompt} />
      {session.hook ? <HookSection hook={session.hook} /> : null}
    </div>
  );
}

function HookSection({ hook }: { hook: SessionHookState }) {
  const items: KeyValueListItem[] = [
    kv("State file", hook.stateFile),
    kv(
      "Process",
      [hook.alive ? "alive" : "not running", hook.pid ? `pid ${hook.pid}` : ""]
        .filter(Boolean)
        .join(" - "),
    ),
    kv("Socket", hook.socket ? "known" : "unknown"),
    kv(
      "Waiter",
      hook.waiterArmed && hook.waiter
        ? `armed until ${formatDate(hook.waiter.expiresAt)}`
        : "not armed",
    ),
    kv("Surface", surfaceLabel(hook.surface)),
    kv(
      "Turns",
      hook.turns
        ? [String(hook.turns.count), hook.turns.lastEvent ? `last ${hook.turns.lastEvent}` : ""]
            .filter(Boolean)
            .join(" - ")
        : undefined,
    ),
    kv("Inbox", inboxLabel(hook.inbox)),
    kv("Updated", formatDate(hook.updatedAt)),
    kv("Ended", hook.endedAt ? formatDate(hook.endedAt) : undefined),
  ];
  return (
    <>
      <section>
        <h3 className="mb-density-2 text-xs font-semibold uppercase text-muted-foreground">
          Captain hook
        </h3>
        <KeyValueList items={items} />
      </section>
      <JsonSection title="Lineage" value={hook.lineage} />
      <JsonSection title="Launch" value={hook.launch} />
      <JsonSection title="Owner metadata" value={hook.metadata} />
    </>
  );
}

function surfaceLabel(surface?: SessionHookState["surface"]) {
  const id = surface?.surfaceRef || surface?.surfaceId;
  if (!id) return undefined;
  const workspace = surface?.workspace || surface?.workspaceId;
  return workspace ? `${id} (${workspace})` : id;
}

function inboxLabel(inbox?: SessionHookState["inbox"]) {
  const parts = (["queued", "delivered", "read"] as const)
    .filter((state) => inbox?.[state])
    .map((state) => `${inbox![state]} ${state}`);
  return parts.length > 0 ? parts.join(", ") : undefined;
}

function RawPanel({ value }: { value: unknown }) {
  return (
    <CodeBlock
      language="json"
      source={jsonSource(value)}
      copyable
      jsonDefaultOpenDepth={1}
    />
  );
}

function JsonSection({ title, value }: { title: string; value: unknown }) {
  if (
    value === undefined ||
    value === null ||
    (Array.isArray(value) && value.length === 0)
  )
    return null;
  return (
    <section>
      <h3 className="mb-density-2 text-xs font-semibold uppercase text-muted-foreground">
        {title}
      </h3>
      <CodeBlock
        language="json"
        source={jsonSource(value)}
        jsonDefaultOpenDepth={1}
      />
    </section>
  );
}

function Th({ children }: { children: ReactNode }) {
  return <th className="px-density-3 py-density-2 font-medium">{children}</th>;
}

function Td({ children }: { children: ReactNode }) {
  return <td className="px-density-3 py-density-2">{children}</td>;
}

function jsonSource(value: unknown) {
  if (typeof value === "string") {
    try {
      return JSON.stringify(JSON.parse(value), null, 2);
    } catch {
      return value;
    }
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function usageLabel(usage?: SessionUsage | SessionCost) {
  const total = tokenTotal(usage);
  return total ? `${compactTokens(total)} tokens` : muted("-");
}

function costLabel(cost?: SessionCost) {
  const total = costTotal(cost);
  return total ? formatCost(total) : muted("-");
}

function gitLabel(git?: {
  branch?: string;
  commit?: string;
  worktree?: string;
  diff?: string;
}) {
  if (!git) return "";
  return [git.branch, git.commit, git.worktree, git.diff ? "diff" : ""]
    .filter(Boolean)
    .join(" ");
}

function liveLabel(live?: SessionLiveProcess) {
  if (!live) return "";
  return [
    live.status || (live.active ? "active" : "inactive"),
    live.pid ? `pid ${live.pid}` : "",
    live.command,
  ]
    .filter(Boolean)
    .join(" - ");
}

function healthLabel(health?: SessionHealth[]) {
  return (
    health?.map((item) => `${item.severity}:${item.kind}`).join(", ") ?? ""
  );
}
