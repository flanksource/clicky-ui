import type { ReactNode } from "react";
import type { LookupFetcher } from "../components/json-schema-form-runtime-types";
import { Modal, type ModalSize } from "../overlay/Modal";
import type { PromptSnapshot } from "../hooks/use-prompts";
import { PromptForm } from "./PromptForm";

export interface PromptDialogProps {
  /** The pending prompt to answer. Its `schema` drives the rendered form. */
  prompt: PromptSnapshot;
  /** Base path the prompt API is mounted under, e.g. "/api/todos". */
  basePath: string;
  open: boolean;
  /** Closes the modal without answering (the prompt stays pending). */
  onClose: () => void;
  /** Called after the prompt is successfully answered or cancelled. */
  onResolved?: (() => void) | undefined;
  /** Resolves the options of the schema's `x-clicky-lookup` fields (e.g. a connection picker). */
  lookupFetcher?: LookupFetcher | undefined;
  /** Where the connections service is mounted; lets a `format: "connection"` field create the connection it is missing. */
  connectionApiBase?: string | undefined;
  /** The dialog width; a form of several fields needs more than a confirm box. */
  size?: ModalSize | undefined;
  /**
   * Answers the prompt with the host's own form instead of PromptForm (e.g. a
   * page-runtime form for a prompt that names a `page` or `runtime`). Returning
   * null keeps PromptForm. The returned form answers the prompt itself and calls
   * `onResolved` when it has.
   */
  renderForm?: PromptFormRenderer | undefined;
}

/** A host form for a prompt, or null to use PromptForm. */
export type PromptFormRenderer = (props: { prompt: PromptSnapshot; basePath: string; onResolved: () => void }) => ReactNode | null;

// PromptDialog is PromptForm inside a Modal: the prompt's title and description
// head the dialog, Submit/Cancel are pinned in its footer, and answering closes
// it. It is the human side of the same mechanism an AI model elicits through.
export function PromptDialog({ prompt, basePath, open, onClose, onResolved, lookupFetcher, connectionApiBase, size = "xl", renderForm }: PromptDialogProps) {
  const resolved = () => {
    onResolved?.();
    onClose();
  };
  const custom = renderForm?.({ prompt, basePath, onResolved: resolved }) ?? null;
  if (custom !== null) {
    return (
      <Modal open={open} size={size} onClose={onClose} title={prompt.title} subtitle={prompt.description}>
        {custom}
      </Modal>
    );
  }
  return (
    <PromptForm
      prompt={prompt}
      basePath={basePath}
      lookupFetcher={lookupFetcher}
      connectionApiBase={connectionApiBase}
      onResolved={resolved}
      frame={({ form, actions }) => (
        <Modal open={open} size={size} onClose={onClose} title={prompt.title} subtitle={prompt.description} footer={actions}>
          {form}
        </Modal>
      )}
    />
  );
}
