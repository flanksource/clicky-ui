import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DOCUMENT_ANCHOR, ToastProvider, useToast } from "@flanksource/clicky-ui";
import { useQuery } from "@tanstack/react-query";

import { errorMessage } from "../api";
import { queryClient } from "../query-client";
import { fetchPromptRuns, type PromptRun } from "./prompt-runs-api";
import { RunPromptDialog, type PromptTarget } from "./RunPromptDialog";

type PromptRunsContext = {
  /** Opens the prompt dialog for an element or a whole page. */
  openPrompt: (target: PromptTarget) => void;
};

const PromptRuns = createContext<PromptRunsContext | null>(null);

export function usePromptRuns(): PromptRunsContext {
  const value = useContext(PromptRuns);
  if (!value) {
    throw new Error("usePromptRuns must be used inside <PromptRunsProvider>");
  }
  return value;
}

const POLL_MS = 3000;
const PROMPT_RUNS_KEY = ["prompt-runs"] as const;

function settledMessage(run: PromptRun): { message: string; tone: "success" | "info" | "danger" } {
  switch (run.state) {
    case "done":
      return {
        message: run.page.startsWith("folder:") ? `${run.promptName} finished; findings are on the reviewed documents.` : `${run.promptName} finished; its findings are a comment on the ${run.anchor === DOCUMENT_ANCHOR ? "page" : "element"}.`,
        tone: "success",
      };
    case "empty":
      return { message: `${run.promptName} found no issues.`, tone: "info" };
    default:
      return { message: `${run.promptName} failed: ${run.error ?? "unknown error"}`, tone: "danger" };
  }
}

/**
 * The runs this tab follows: those already going when it loaded, and those it
 * starts. Polls while any is running and announces each as it settles.
 */
function usePromptRunWatcher() {
  const { toast } = useToast();
  const [pending, setPending] = useState<string[]>([]);
  const restored = useRef(false);
  const runs = useQuery({
    queryKey: PROMPT_RUNS_KEY,
    queryFn: fetchPromptRuns,
    refetchInterval: pending.length > 0 ? POLL_MS : false,
    refetchOnWindowFocus: false,
  }, queryClient);
  const { data, error, errorUpdatedAt } = runs;

  useEffect(() => {
    if (!data) return;
    if (!restored.current) {
      restored.current = true;
      const running = data.filter((run) => run.state === "running").map((run) => run.runId);
      if (running.length > 0) setPending((current) => [...new Set([...current, ...running])]);
    }
    const settled: string[] = [];
    for (const runId of pending) {
      const run = data.find((entry) => entry.runId === runId);
      if (!run) {
        toast({ message: `Prompt run ${runId} is no longer known (the playground restarted?)`, tone: "danger", durationMs: 0 });
      } else if (run.state !== "running") {
        const { message, tone } = settledMessage(run);
        toast({ message, tone, ...(tone === "danger" ? { durationMs: 0 } : {}) });
      } else continue;
      settled.push(runId);
    }
    if (settled.length > 0) setPending((current) => current.filter((id) => !settled.includes(id)));
  }, [data, pending, toast]);

  useEffect(() => {
    if (error) toast({ message: `Prompt runs could not be read: ${errorMessage(error)}`, tone: "danger" });
  }, [errorUpdatedAt, toast]);

  return useCallback(async (run: PromptRun) => {
    // A list read sent before the run started does not have it and would report it as lost.
    await queryClient.cancelQueries({ queryKey: PROMPT_RUNS_KEY });
    queryClient.setQueryData<PromptRun[]>(PROMPT_RUNS_KEY, (current) => current && [...current.filter((entry) => entry.runId !== run.runId), run]);
    setPending((current) => [...new Set([...current, run.runId])]);
  }, []);
}

/**
 * Owns "Prompt…" from the element menu: the prompt dialog, and toasts for the
 * runs it starts. Results land as comments through the server.
 */
export function PromptRunsProvider({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <PromptRunsState>{children}</PromptRunsState>
    </ToastProvider>
  );
}

function PromptRunsState({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [target, setTarget] = useState<PromptTarget | null>(null);
  const follow = usePromptRunWatcher();
  const value = useMemo<PromptRunsContext>(() => ({ openPrompt: setTarget }), []);

  return (
    <PromptRuns.Provider value={value}>
      {children}
      <RunPromptDialog
        target={target}
        onClose={() => setTarget(null)}
        onStarted={(run) => {
          setTarget(null);
          void follow(run);
          toast({ message: `Running ${run.promptName}…`, tone: "info" });
        }}
      />
    </PromptRuns.Provider>
  );
}
