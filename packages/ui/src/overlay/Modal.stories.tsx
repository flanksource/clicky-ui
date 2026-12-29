import type { Meta, StoryObj } from "@storybook/react-vite";
import { useId, useState } from "react";
import { Button } from "../components/button";
import { InputField } from "../components/InputField";
import { Modal } from "./Modal";
import { ModalProvider } from "./ModalProvider";
import { ToastProvider } from "./Toast";
import {
  useModal,
  type HostedModalProps,
  type ModalFormDefinition,
  type ModalSubmissionResult,
} from "./modal-context";

const meta: Meta<typeof Modal> = {
  title: "Overlay/Modal",
  component: Modal,
  args: {
    open: true,
    title: "Confirm action",
    size: "md",
    closeOnBackdrop: false,
    closeOnEsc: true,
    hideClose: false,
    expandable: true,
    onClose: () => undefined,
    children: <p className="text-sm">Are you sure you want to proceed?</p>,
  },
  argTypes: {
    size: {
      control: "inline-radio",
      options: ["sm", "md", "lg", "xl", "full"],
      description: "Width/height preset for the dialog panel.",
      table: { category: "Layout", defaultValue: { summary: "md" } },
    },
    title: { control: "text", table: { category: "Layout" } },
    open: {
      control: "boolean",
      description: "Controls whether the modal is mounted.",
      table: { category: "State" },
    },
    closeOnBackdrop: {
      control: "boolean",
      description: "Close when the backdrop is clicked. Off by default.",
      table: { category: "Behavior", defaultValue: { summary: "false" } },
    },
    closeOnEsc: {
      control: "boolean",
      description: "Close when Escape is pressed.",
      table: { category: "Behavior", defaultValue: { summary: "true" } },
    },
    hideClose: {
      control: "boolean",
      description: "Hide the header close button.",
      table: { category: "Behavior" },
    },
    expandable: {
      control: "boolean",
      description: "Show the expand/restore-to-fullscreen button.",
      table: { category: "Behavior", defaultValue: { summary: "true" } },
    },
    confirmClose: {
      control: "boolean",
      description:
        "Guard every close path behind a discard-confirmation prompt; onClose only fires once confirmed. Pass an options object to customise the copy.",
      table: { category: "Behavior", defaultValue: { summary: "false" } },
    },
    onClose: { control: false, table: { category: "Events" } },
    children: { control: false, table: { category: "Content" } },
    footer: { control: false, table: { category: "Content" } },
    headerSlot: { control: false, table: { category: "Content" } },
  },
  parameters: {
    docs: {
      description: {
        component: [
          "Centered modal overlay with an optional header, footer, backdrop/Escape closing, focus restoration, and built-in expand-to-fullscreen behavior.",
          "",
          "**When to use**",
          "- Confirmations, short forms, and row-detail panels that should trap focus.",
          '- Prefer `size="sm"` for confirmations and `lg`/`xl` for detail content; users can expand to fullscreen when `expandable` is on.',
          "",
          "**Behavior**",
          "- Closes on Escape (`closeOnEsc`, on by default) and the close button; backdrop click is opt-in via `closeOnBackdrop`.",
          "- Nests cleanly: a modal opened over another renders above it without hiding it, and Escape closes one layer at a time (topmost first).",
          "- Restores focus to the previously-focused element on close.",
          "- When `title` is a string it becomes the dialog's accessible label.",
          "- Below 640px, the modal becomes a full mobile page: it slides over the previous view, uses a back-navigation header, and keeps its header and footer pinned while the body scrolls.",
          "",
          "**Usage**",
          "```tsx",
          "const [open, setOpen] = useState(false);",
          '<Modal open={open} onClose={() => setOpen(false)} title="Delete item" size="sm"',
          "  footer={<button onClick={() => setOpen(false)}>Cancel</button>}>",
          "  <p>This action cannot be undone.</p>",
          "</Modal>",
          "```",
          "",
          "The **Playground** story renders the modal open inline so the controls drive it directly; the other stories show the trigger-button pattern you'll use in real apps.",
        ].join("\n"),
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof Modal>;

export const Playground: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "The modal is rendered open inside the story canvas so every prop in the controls panel takes effect immediately. Toggle `expandable`, `hideClose`, and `size` to see the header and panel respond.",
      },
    },
  },
  render: (args) => (
    <Modal {...args}>
      {args.children ?? <p className="text-sm">Are you sure you want to proceed?</p>}
    </Modal>
  ),
};

export const Default: Story = {
  render: () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button
          className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground"
          onClick={() => setOpen(true)}
        >
          Open modal
        </button>
        <Modal open={open} onClose={() => setOpen(false)} title="Confirm action">
          <p className="text-sm">Are you sure you want to proceed?</p>
        </Modal>
      </>
    );
  },
};

export const WithFooter: Story = {
  render: () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button
          className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground"
          onClick={() => setOpen(true)}
        >
          Open modal with footer
        </button>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Delete item"
          size="sm"
          footer={
            <div className="flex justify-end gap-density-2">
              <button className="px-3 py-1 text-sm" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button
                className="px-3 py-1 text-sm rounded bg-red-500 text-white"
                onClick={() => setOpen(false)}
              >
                Delete
              </button>
            </div>
          }
        >
          <p className="text-sm">This action cannot be undone.</p>
        </Modal>
      </>
    );
  },
};

export const MobileScrollable: Story = {
  parameters: {
    viewport: {
      defaultViewport: "mobile1",
    },
    docs: {
      description: {
        story:
          "On mobile the modal becomes a borderless, shadowless page with back navigation. Its header and footer stay visible while this long form scrolls inside the body.",
      },
    },
  },
  render: () => (
    <Modal
      open
      onClose={() => {}}
      title="Run capture"
      size="lg"
      footer={
        <div className="flex flex-wrap justify-end gap-density-2">
          <button className="rounded-md border border-border px-3 py-1 text-sm">Cancel</button>
          <button className="rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground">
            Run capture
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-density-3 sm:grid-cols-2">
        {Array.from({ length: 18 }, (_, index) => (
          <label key={index} className="flex min-w-0 flex-col gap-1 text-sm">
            <span className="font-medium">Field {index + 1}</span>
            <input className="min-w-0 rounded-md border border-border px-2 py-1.5" defaultValue="Responsive value" />
          </label>
        ))}
      </div>
    </Modal>
  ),
};

export const ConfirmClose: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "With `confirmClose` set, the close button, Escape, and backdrop all surface a discard prompt; `onClose` runs only after the user confirms. Use it to guard modals holding unsaved edits.",
      },
    },
  },
  render: () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button
          className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground"
          onClick={() => setOpen(true)}
        >
          Open guarded modal
        </button>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Edit context"
          size="lg"
          confirmClose={{
            title: "Discard this context?",
            message: "The endpoints you configured haven't been saved yet.",
            confirmLabel: "Discard",
            cancelLabel: "Keep editing",
          }}
        >
          <p className="text-sm">Try the close button, Escape, or clicking the backdrop.</p>
        </Modal>
      </>
    );
  },
};

export const Expandable: Story = {
  render: () => {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button
          className="px-3 py-1.5 rounded-md bg-primary text-primary-foreground"
          onClick={() => setOpen(true)}
        >
          Open expandable modal
        </button>
        <Modal open={open} onClose={() => setOpen(false)} title="Row detail" size="lg">
          <p className="text-sm">
            Use the expand icon in the header to toggle between the configured size and fullscreen.
          </p>
        </Modal>
      </>
    );
  },
};

function RenameReportForm({ modalProps, initialDraft, submit }: HostedModalProps) {
  const [name, setName] = useState(String(initialDraft.name));
  const formId = useId();
  const nameId = useId();
  const valid = name.trim() !== "";

  return (
    <Modal
      {...modalProps}
      footer={
        <div className="flex justify-end gap-density-2">
          <Button type="button" variant="outline" onClick={modalProps.onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={!valid}>
            Save
          </Button>
        </div>
      }
    >
      <form
        id={formId}
        className="space-y-density-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          const draft = { name: name.trim() };
          void submit({
            draft,
            ...(initialDraft.toast
              ? {
                  toast: {
                    pending: `Renaming to ${draft.name}…`,
                    success: (saved: string) => ({ message: `Renamed to ${saved}`, tone: "success" as const }),
                  },
                }
              : {}),
            request: () => new Promise<ModalSubmissionResult<string>>((resolve) => {
              window.setTimeout(() => {
                resolve(draft.name.toLowerCase() === "taken"
                  ? { status: "rejected", error: "A report named “Taken” already exists." }
                  : { status: "success", value: draft.name });
              }, 5000);
            }),
          });
        }}
      >
        <label className="block text-sm font-medium" htmlFor={nameId}>
          Report name
        </label>
        <InputField id={nameId} required value={name} onChange={setName} />
      </form>
    </Modal>
  );
}

const reportForms = {
  renameReport: {
    title: "Rename report",
    Form: RenameReportForm,
    recovery: {
      serialize: (draft) => ({ name: String(draft.name) }),
      restore: (saved) => {
        if (saved && typeof saved === "object" && "name" in saved && typeof saved.name === "string") {
          return { name: saved.name };
        }
        throw new Error("Invalid report draft");
      },
    },
  },
} satisfies Record<string, ModalFormDefinition>;

function ReportPage({ onNavigate }: { onNavigate: () => void }) {
  const { openModal } = useModal();
  return (
    <div className="flex flex-wrap gap-density-2">
      <Button type="button" onClick={() => openModal("renameReport", { name: "Weekly report" })}>
        Rename report
      </Button>
      <Button type="button" variant="outline" onClick={onNavigate}>
        View activity
      </Button>
    </div>
  );
}

export const OptimisticSubmission: Story = {
  parameters: {
    docs: {
      description: {
        story: [
          "Mount `ModalProvider` above the route outlet. Register the hosted form once and use `useModal().openModal(formKey, initialDraft)` to open it. Spread its `modalProps` into `Modal` and keep the draft in the hosted form so inputs survive minimization.",
          "",
          "Give forms that support reload recovery a `recovery` codec. The provider saves the fields selected by `serialize` before dispatch and validates them with `restore` after reload. Use a scope tied to the app, account, and workspace.",
          "",
          'Save to see the pending card. Use the name `Taken` for a server rejection, or refresh while submitting to restore the draft with an unknown outcome.',
        ].join("\n"),
      },
    },
  },
  render: function OptimisticSubmissionStory() {
    const [activity, setActivity] = useState(false);
    return (
      <ModalProvider scope="storybook:demo:reports" forms={reportForms}>
        {activity ? (
          <div className="space-y-density-2">
            <h2 className="font-semibold">Report activity</h2>
            <Button type="button" variant="outline" onClick={() => setActivity(false)}>
              Back to reports
            </Button>
          </div>
        ) : (
          <ReportPage onNavigate={() => setActivity(true)} />
        )}
      </ModalProvider>
    );
  },
};

function RenameWithToast() {
  const { openModal } = useModal();
  return (
    <Button
      type="button"
      onClick={() => openModal("renameReport", { name: "Weekly report", toast: true })}
    >
      Rename report
    </Button>
  );
}

export const DialogToToast: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Give a submission a `toast` and put a `ToastProvider` above the `ModalProvider`: the dialog becomes a toast that turns into the result. A failure reopens the dialog with its draft. Use the name `Taken` to see that.",
      },
    },
  },
  render: () => (
    <ToastProvider>
      <ModalProvider scope="storybook:demo:toast-reports" forms={reportForms}>
        <RenameWithToast />
      </ModalProvider>
    </ToastProvider>
  ),
};
