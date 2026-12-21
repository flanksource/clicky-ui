import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { ReportShell } from "./ReportShell";
import { useReportProgress, type ReportProgressBase } from "./useReportProgress";

const meta: Meta<typeof ReportShell> = {
  title: "Reports/ReportShell",
  component: ReportShell,
  parameters: {
    docs: {
      description: {
        component:
          "Tabbed report frame on Workspace. Every tab stays mounted (inactive panels are hidden), `actions` sit at the end of the tab bar, and printing keeps only the active panel. See docs/reports.md.",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof ReportShell>;

type Checks = ReportProgressBase & { done: string[] };

const STEPS: string[] = ["Install", "Configure", "Verify"];

function Checklist() {
  const { progress, save } = useReportProgress<Checks>({
    storageKey: "story.report.checks",
    revision: "story",
    create: (revision) => ({ version: 1, revision, done: [] }),
    validate: (input) => {
      const { done } = input;
      if (!Array.isArray(done) || !done.every((step) => typeof step === "string" && STEPS.includes(step))) {
        throw new Error("done must be an array of known steps");
      }
      return { version: 1, revision: String(input.revision), done: done as string[] };
    },
  });
  return (
    <ul className="p-4">
      {STEPS.map((step) => (
        <li key={step}>
          <label>
            <input
              type="checkbox"
              checked={progress.done.includes(step)}
              onChange={(event) =>
                save({
                  ...progress,
                  done: event.target.checked ? [...progress.done, step] : progress.done.filter((id) => id !== step),
                })
              }
            />{" "}
            {step}
          </label>
        </li>
      ))}
    </ul>
  );
}

function Demo() {
  const [active, setActive] = useState("summary");
  return (
    <div className="h-[420px]">
      <ReportShell
        active={active}
        onSelect={setActive}
        actions={
          <button type="button" className="rounded border border-border px-2 py-1 text-sm" onClick={() => window.print()}>
            Print
          </button>
        }
        tabs={[
          { id: "summary", label: "Summary", content: <p className="p-4">Overview of the report.</p> },
          { id: "checklist", label: "Checklist", content: <Checklist /> },
        ]}
      />
    </div>
  );
}

export const Default: Story = {
  render: () => {
    window.localStorage.removeItem("story.report.checks:story");
    return <Demo />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("tab", { name: "Checklist" }));
    await userEvent.click(canvas.getByLabelText("Configure"));
    await userEvent.click(canvas.getByRole("tab", { name: "Summary" }));
    await expect(canvas.getByLabelText("Configure", { selector: "input" })).not.toBeVisible();
    await userEvent.click(canvas.getByRole("tab", { name: "Checklist" }));
    await expect(canvas.getByLabelText("Configure")).toBeChecked();
  },
};
