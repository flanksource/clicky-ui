import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button } from "../components/button";
import { CommentProvider } from "./CommentProvider";
import { CommentSidePanel } from "./CommentSidePanel";
import { dottedAnchorResolver, useCommentContext } from "./comment-context";
import {
  sampleComments,
  sampleConfig,
  useDemoCommentStore,
} from "./comment-fixtures";

const meta = {
  title: "Comments/CommentSidePanel",
  component: CommentSidePanel,
  parameters: { layout: "padded" },
  tags: ["autodocs"],
} satisfies Meta<typeof CommentSidePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

const anchorLabels = { summary: "Summary", "details.row.3": "Details · Row 3" };

function FocusBar() {
  const ctx = useCommentContext();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        variant="outline"
        onClick={() => ctx.focusAnchor("summary")}
      >
        Focus “Summary”
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => ctx.focusAnchor("details.row.3")}
      >
        Focus “Details”
      </Button>
      <Button size="sm" variant="ghost" onClick={ctx.openCommentList}>
        Toggle all
      </Button>
    </div>
  );
}

function Demo() {
  const { comments, callbacks } = useDemoCommentStore(sampleComments);
  return (
    <CommentProvider
      comments={comments}
      config={sampleConfig}
      resolveAnchor={dottedAnchorResolver}
      {...callbacks}
    >
      <div className="flex gap-6">
        <div className="flex-1 space-y-3">
          <FocusBar />
          <p className="text-sm text-muted-foreground">
            The rail tracks the provider state: focus an anchor for a single
            thread, or open the full document feed.
          </p>
        </div>
        <CommentSidePanel anchorLabels={anchorLabels} />
      </div>
    </CommentProvider>
  );
}

export const Default: Story = { render: () => <Demo /> };

function ExternalDocumentDemo() {
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null);
  const [ready, setReady] = useState(false);
  const { comments, callbacks } = useDemoCommentStore(sampleComments);
  const elementFor = (anchor: string) =>
    ready ? frame?.contentDocument?.getElementById(anchor) : null;
  return (
    <CommentProvider
      comments={comments}
      config={sampleConfig}
      initialRailMode="all"
      {...callbacks}
      getAnchorTop={(anchor) =>
        elementFor(anchor)?.getBoundingClientRect().top ?? null
      }
      onScrollToAnchor={(anchor, options) => {
        const element = elementFor(anchor);
        if (!element) return false;
        element.scrollIntoView({
          ...(options.behavior ? { behavior: options.behavior } : {}),
          ...(options.block ? { block: options.block } : {}),
        });
        return true;
      }}
    >
      <div className="flex gap-6">
        <iframe
          ref={setFrame}
          title="Annotated document"
          onLoad={() => setReady(true)}
          className="h-80 min-w-0 flex-1 rounded-md border border-border"
          srcDoc={
            '<!doctype html><html lang="en"><head><title>Annotated document</title></head><body style="font:16px system-ui;padding:24px"><h1 id="summary">Summary</h1><p>Click a comment to scroll this independent document.</p><section style="margin-top:700px" id="details.row.3"><h2>Details · Row 3</h2></section></body></html>'
          }
        />
        <CommentSidePanel focusedAlignment="flow" anchorLabels={anchorLabels} />
      </div>
    </CommentProvider>
  );
}

export const ExternalDocument: Story = {
  render: () => <ExternalDocumentDemo />,
};

function LoadingAndErrorDemo() {
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const { comments, callbacks } = useDemoCommentStore(sampleComments);
  return (
    <CommentProvider
      comments={state === "ready" ? comments : []}
      config={sampleConfig}
      resolveAnchor={dottedAnchorResolver}
      initialRailMode="all"
      loading={state === "loading"}
      error={state === "error" ? new Error("GET /api/comments failed with 503") : null}
      onRetry={() => setState("loading")}
      {...callbacks}
    >
      <div className="flex gap-6">
        <div className="flex-1 space-y-3">
          <div className="flex gap-2">
            {(["loading", "error", "ready"] as const).map((next) => (
              <Button key={next} size="sm" variant={state === next ? "default" : "outline"} onClick={() => setState(next)}>
                {next}
              </Button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            A fetch in flight shows a loading status instead of "No open comments"; a failed fetch shows the error with Retry
            when the host supplies `onRetry`.
          </p>
        </div>
        <CommentSidePanel anchorLabels={anchorLabels} />
      </div>
    </CommentProvider>
  );
}

export const LoadingAndError: Story = {
  render: () => <LoadingAndErrorDemo />,
};
