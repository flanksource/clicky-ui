import type { Meta, StoryObj } from "@storybook/react-vite";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { MdxEditorField, type MdxEditorFieldError, type MdxEditorHandle } from "./MdxEditorField";

const meta = {
  title: "Components/MdxEditorField",
  component: MdxEditorField,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Markdown editor backed by MDXEditor, loaded on demand. A `ref` exposes `getMarkdown`, `setMarkdown`, `focus` and `insertMarkdown`; `fullHeight` fills a sized container and scrolls inside it; a parse failure shows the line, column and a source snippet and is reported through `onError`; `wrapEditor` mounts the editor inside host context providers so plugin UI can read them. If the editor chunk fails to load the field says so and keeps a source textarea.",
      },
    },
  },
  argTypes: {
    onChange: { control: false },
    onError: { control: false },
    wrapEditor: { control: false },
    plugins: { control: false },
    jsxComponents: { control: false },
  },
} satisfies Meta<typeof MdxEditorField>;

export default meta;
type Story = StoryObj<typeof meta>;

const PLAN = "# Quarterly close\n\n1. Reconcile the bank feed.\n2. Review accruals.\n";

export const Default: Story = {
  render: (args) => {
    const [value, setValue] = useState(PLAN);
    return (
      <div className="max-w-2xl">
        <MdxEditorField {...args} value={value} onChange={setValue} />
      </div>
    );
  },
};

export const ImperativeHandle: Story = {
  parameters: {
    docs: { description: { story: "The buttons drive the document through the `ref` without owning its text." } },
  },
  render: () => {
    const handle = useRef<MdxEditorHandle>(null);
    const [value, setValue] = useState(PLAN);
    return (
      <div className="max-w-2xl space-y-3">
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handle.current?.insertMarkdown("**Reviewed by finance.** ")}>
            Insert note
          </Button>
          <Button size="sm" variant="outline" onClick={() => handle.current?.setMarkdown("# Cleared\n")}>
            Replace
          </Button>
          <Button size="sm" variant="outline" onClick={() => handle.current?.focus()}>
            Focus
          </Button>
        </div>
        <MdxEditorField ref={handle} value={value} onChange={setValue} />
      </div>
    );
  },
};

export const FullHeight: Story = {
  parameters: {
    layout: "fullscreen",
    docs: { description: { story: "In a container with a height the editor fills it, the toolbar stays put and the document scrolls inside." } },
  },
  render: () => {
    const [value, setValue] = useState(Array.from({ length: 40 }, (_, index) => `Paragraph ${index + 1} of the document.`).join("\n\n"));
    return (
      <div className="h-[28rem] p-4">
        <MdxEditorField fullHeight value={value} onChange={setValue} />
      </div>
    );
  },
};

export const LineAwareError: Story = {
  parameters: {
    docs: { description: { story: "A malformed JSX tag on line 3. The alert names the line and column and draws the source around it; the textarea keeps the text so it can be corrected, and Retry reloads the rich editor." } },
  },
  render: () => {
    const [value, setValue] = useState("# Plan\n\n<Journal date=>\n\nBody text\n");
    const [reported, setReported] = useState<MdxEditorFieldError | null>(null);
    return (
      <div className="max-w-2xl space-y-3">
        <MdxEditorField mdxSyntax value={value} onChange={setValue} onError={setReported} />
        <pre className="rounded-md bg-muted p-density-3 text-xs">onError: {reported ? JSON.stringify({ kind: reported.kind, ...(reported.kind === "parse" ? { line: reported.line, column: reported.column } : {}) }) : "not called"}</pre>
      </div>
    );
  },
};

const OrgContext = createContext("no organisation");

function OrgBadge(): ReactNode {
  return <span className="ml-auto self-center px-2 text-xs text-muted-foreground">Org: {useContext(OrgContext)}</span>;
}

export const WithHostContext: Story = {
  parameters: {
    docs: { description: { story: "`wrapEditor` puts the editor under the host's provider, so a toolbar extra (or a JSX block editor) reads it." } },
  },
  render: () => {
    const [value, setValue] = useState(PLAN);
    return (
      <div className="max-w-2xl">
        <MdxEditorField
          value={value}
          onChange={setValue}
          toolbar={{ extra: <OrgBadge /> }}
          wrapEditor={(editor) => <OrgContext.Provider value="Acme Holdings">{editor}</OrgContext.Provider>}
        />
      </div>
    );
  },
};
