import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import { ErrorWrapper } from "./ErrorWrapper";

const STORY_ERROR = new Error("The dashboard request failed with HTTP 502", {
  cause: "upstream service unavailable",
});
STORY_ERROR.stack = [
  "Error: The dashboard request failed with HTTP 502",
  "    at loadDashboard (src/pages/Dashboard.tsx:84:15)",
  "    at Dashboard (src/pages/Dashboard.tsx:27:3)",
].join("\n");

function BrokenDashboard(): never {
  throw STORY_ERROR;
}

const meta = {
  title: "Components/ErrorWrapper",
  component: ErrorWrapper,
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "Full-page React error boundary with normalized diagnostics and a support-ready copy action.",
      },
    },
  },
  argTypes: {
    children: { control: false },
    onError: { control: false },
  },
} satisfies Meta<typeof ErrorWrapper>;

export default meta;
type Story = StoryObj<typeof meta>;

function RouteDemo() {
  const [route, setRoute] = useState("/broken");
  return (
    <div className="flex h-96 flex-col border border-border">
      <nav className="flex gap-density-2 border-b border-border p-density-2 text-sm">
        <button type="button" onClick={() => setRoute("/broken")}>
          Broken page
        </button>
        <button type="button" onClick={() => setRoute("/healthy")}>
          Healthy page
        </button>
      </nav>
      <div className="min-h-0 flex-1 overflow-auto">
        <ErrorWrapper variant="inline" resetKeys={[route]}>
          {route === "/broken" ? <BrokenDashboard /> : <p className="p-density-4">The healthy page rendered.</p>}
        </ErrorWrapper>
      </div>
    </div>
  );
}

export const InlineWithResetKeys: Story = {
  parameters: {
    layout: "padded",
    docs: {
      description: {
        story:
          "`variant=\"inline\"` fills the region it sits in and keeps the surrounding chrome usable. `resetKeys` resets the boundary when a key changes after a crash — here the route, so navigating away recovers.",
      },
    },
  },
  render: () => <RouteDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Healthy page" }));
    await expect(canvas.getByText("The healthy page rendered.")).toBeInTheDocument();
  },
};

export const Default: Story = {
  render: () => (
    <ErrorWrapper>
      <BrokenDashboard />
    </ErrorWrapper>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeInTheDocument();
    await expect(
      canvas.getByRole("heading", { name: "Something went wrong" }),
    ).toBeInTheDocument();
  },
};
