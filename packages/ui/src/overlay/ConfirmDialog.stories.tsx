import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "../components/button";
import { ConfirmDialog } from "./ConfirmDialog";
import { useConfirm } from "./useConfirm";

const meta: Meta<typeof ConfirmDialog> = {
  title: "Overlay/ConfirmDialog",
  component: ConfirmDialog,
  args: {
    open: true,
    title: "Run against staging?",
    message: "Evaluates the expression once per sample (5 runs).",
    warning: "Custom SQL functions may change data or consume a generated value.",
    confirmLabel: "Run",
    cancelLabel: "Cancel",
    variant: "default",
    onConfirm: () => undefined,
    onCancel: () => undefined,
  },
  argTypes: {
    variant: {
      control: "inline-radio",
      options: ["default", "destructive"],
      table: { category: "Layout", defaultValue: { summary: "default" } },
    },
    onConfirm: { control: false, table: { category: "Events" } },
    onCancel: { control: false, table: { category: "Events" } },
  },
  parameters: {
    docs: {
      description: {
        component: [
          "A small `Modal` asking the user to confirm an action, with an optional warning banner.",
          "",
          "**Behavior**",
          "- Escape and the close button cancel.",
          "",
          "**Usage**",
          "```tsx",
          "const { confirm, dialog } = useConfirm();",
          "if (await confirm({ title: 'Delete?', warning: '…' })) remove();",
          "return <>{dialog}</>;",
          "```",
        ].join("\n"),
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ConfirmDialog>;

export const Playground: Story = {};

export const PendingAndError: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "An async destructive action: while `pending` the confirm button is disabled and busy; when the server refuses, `error` shows as an alert above the footer (the `warning` callout stays for the action's risk). Cancel and Escape remain available.",
      },
    },
  },
  render: () => {
    const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
    return (
      <ConfirmDialog
        open
        title="Delete process group?"
        message="Its processes are detached, not stopped."
        warning="This cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        pending={state === "pending"}
        error={state === "failed" ? "409 Conflict: the group is still referenced by a rule." : undefined}
        onConfirm={() => {
          setState("pending");
          setTimeout(() => setState("failed"), 800);
        }}
        onCancel={() => setState("idle")}
      />
    );
  },
};

export const RequiredReason: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "`reason` adds a text field. While it is `required` and blank the confirm button stays disabled; `onConfirm` receives the trimmed text.",
      },
    },
  },
  render: () => {
    const [submitted, setSubmitted] = useState<string | null>(null);
    return (
      <div className="space-y-3">
        <ConfirmDialog
          open
          title="Reject 3 approval requests?"
          message="The requesters are notified with your reason."
          confirmLabel="Reject"
          variant="destructive"
          reason={{ label: "Rejection reason", placeholder: "Why is this being rejected?", required: true }}
          onConfirm={(reason) => setSubmitted(reason ?? "")}
          onCancel={() => setSubmitted(null)}
        />
        <p className="text-sm text-muted-foreground">Submitted reason: {submitted ?? "none"}</p>
      </div>
    );
  },
};

export const PromiseHookWithReason: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "`confirmWithReason` resolves `{ reason }` when confirmed and `null` when cancelled, so `if (answer)` is the confirmed branch.",
      },
    },
  },
  render: () => {
    const { confirmWithReason, dialog } = useConfirm();
    const [reason, setReason] = useState<string | null>(null);
    return (
      <div className="space-y-3">
        <Button
          onClick={async () => {
            const answer = await confirmWithReason({
              title: "Reject this request?",
              confirmLabel: "Reject",
              variant: "destructive",
              reason: { label: "Reason", required: true },
            });
            if (answer) setReason(answer.reason);
          }}
        >
          Reject
        </Button>
        <p className="text-sm text-muted-foreground">Last reason: {reason ?? "none"}</p>
        {dialog}
      </div>
    );
  },
};

export const PromiseHook: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "`useConfirm` returns a promise-based `confirm` and the dialog to render. The promise resolves true on confirm and false on cancel, Escape or close.",
      },
    },
  },
  render: () => {
    const { confirm, dialog } = useConfirm();
    const [runs, setRuns] = useState(0);
    return (
      <div className="space-y-3">
        <Button
          onClick={async () => {
            const confirmed = await confirm({
              title: "Run against staging?",
              warning: "Custom SQL functions may change data or consume a generated value.",
              confirmLabel: "Run",
            });
            if (confirmed) setRuns((count) => count + 1);
          }}
        >
          Run
        </Button>
        <p className="text-sm text-muted-foreground">Runs: {runs}</p>
        {dialog}
      </div>
    );
  },
};
