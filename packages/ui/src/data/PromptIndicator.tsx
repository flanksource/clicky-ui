import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../components/button";
import { DropdownMenu } from "../overlay/DropdownMenu";
import { Icon } from "./Icon";
import { UiQuestion } from "../icons";
import { cn } from "../lib/utils";
import { usePrompts, type PromptFilter, type PromptSnapshot } from "../hooks/use-prompts";
import type { LookupFetcher } from "../components/json-schema-form-runtime-types";
import { PromptDialog, type PromptFormRenderer } from "./PromptDialog";
import { PromptList } from "./PromptList";
import { orderPrompts, summarizePrompts } from "./PromptBanner.model";
import { TEST_OUTCOMES } from "./test-runner/marks";

export interface PromptIndicatorProps extends PromptFilter {
  /** Base path the prompt API is mounted under, e.g. "/api/todos". */
  basePath?: string | undefined;
  enabled?: boolean | undefined;
  /** Classes for the trigger button. */
  className?: string | undefined;
  /** Passed to the answer dialog to resolve the schema's `x-clicky-lookup` fields. */
  lookupFetcher?: LookupFetcher | undefined;
  /** Passed to the answer dialog so a `format: "connection"` field can create the connection it is missing. */
  connectionApiBase?: string | undefined;
  /**
   * Open each prompt's answer dialog once, as soon as it becomes pending:
   * closing it without answering leaves it pending in the panel rather than
   * reopening it.
   */
  autoOpen?: boolean | undefined;
  /** Passed to the answer dialog: the host's own form for a prompt, or null for PromptForm. */
  renderForm?: PromptFormRenderer | undefined;
}

// PromptIndicator is the compact form of PromptBanner for a header: "N pending"
// in amber while prompts wait, a muted "Prompts" otherwise. It toggles a panel
// listing the scope's prompts (pending first), and a pending one opens the
// answer dialog.
export function PromptIndicator({
  basePath = "/api/todos",
  enabled,
  className,
  lookupFetcher,
  connectionApiBase,
  autoOpen = false,
  renderForm,
  state: _ignoredState,
  ...filter
}: PromptIndicatorProps) {
  const { prompts, pending } = usePrompts({ ...filter, basePath, ...(enabled !== undefined ? { enabled } : {}) });
  const [active, setActive] = useState<PromptSnapshot | null>(null);
  // An open prompt belongs to the API it came from; answering it on another would post its id there.
  const [activeBase, setActiveBase] = useState(basePath);
  if (activeBase !== basePath) {
    setActiveBase(basePath);
    setActive(null);
  }
  const ordered = useMemo(() => orderPrompts(prompts), [prompts]);
  const count = useMemo(() => summarizePrompts(prompts).pending, [prompts]);

  const autoOpened = useRef(new Set<string>());
  const unopened = autoOpen ? pending.find((prompt) => !autoOpened.current.has(prompt.id)) : undefined;
  useEffect(() => {
    if (!unopened || active) return;
    autoOpened.current.add(unopened.id);
    setActive(unopened);
  }, [unopened, active]);

  // A dialog's answer can land after it was closed and another opened: clear only the prompt it was for.
  const closePrompt = (id: string) => setActive((current) => (current?.id === id ? null : current));

  const label = count > 0 ? `${count} pending` : "Prompts";
  return (
    <>
      <DropdownMenu
        role="dialog"
        menuLabel="Prompts"
        align="right"
        menuClassName="w-80 max-w-[calc(100vw-2rem)] p-1"
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            title={count > 0 ? `${label} — answer from the list` : "No pending prompts"}
            className={cn("gap-1.5", count > 0 ? TEST_OUTCOMES.warned.className : "text-muted-foreground", className)}
          >
            <span className="relative inline-flex">
              <Icon icon={UiQuestion} className="size-4" />
              {count > 0 ? (
                <span data-prompt-pulse="" aria-hidden className="absolute -right-0.5 -top-0.5 size-1.5 animate-pulse rounded-full bg-current" />
              ) : null}
            </span>
            {label}
          </Button>
        }
      >
        {(close) =>
          ordered.length === 0 ? (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">No prompts</div>
          ) : (
            <PromptList
              prompts={ordered}
              activeId={active?.id}
              className="border-0"
              onSelect={(prompt) => {
                close();
                setActive(prompt);
              }}
            />
          )
        }
      </DropdownMenu>
      {active ? (
        <PromptDialog
          key={active.id}
          prompt={active}
          basePath={basePath}
          open={true}
          onClose={() => closePrompt(active.id)}
          lookupFetcher={lookupFetcher}
          connectionApiBase={connectionApiBase}
          renderForm={renderForm}
        />
      ) : null}
    </>
  );
}
