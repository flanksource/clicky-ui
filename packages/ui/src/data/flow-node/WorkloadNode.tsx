import type { CSSProperties, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { BoxNode, type BoxNodeJoin } from "./BoxNode";
import { QueueStats, RedLine, type QueueCounts, type RedMetrics } from "./FlowMetrics";

/** What a workload box shows under its title: queue counters, then RED metrics. */
export interface WorkloadNodeMetrics {
  queue?: QueueCounts;
  red?: RedMetrics;
}

/** One box of a workload: the workload itself, or one of its parts (an endpoint, a port, a listener). */
export interface WorkloadNodePart {
  /** The box element's id, for arrows that attach by id. */
  id?: string;
  name: string;
  subtitle?: string;
  /** A product logo or kind icon, sized by the caller. */
  icon?: ReactNode;
  /** The left stripe's colour; a part without one takes its workload's, so the stripe runs unbroken down the stack. */
  color?: string;
  dashed?: boolean;
  metrics?: WorkloadNodeMetrics;
  /** Rows of the box's own, drawn after its metrics: what the queue and RED rows do not cover. */
  body?: ReactNode;
}

export interface WorkloadNodeWorkload extends WorkloadNodePart {
  /** Parts drawn as boxes joined under the workload, each behind a dashed divider. */
  children?: ReadonlyArray<WorkloadNodePart>;
}

export interface WorkloadNodeProps {
  workload: WorkloadNodeWorkload;
  /**
   * Hang the children below the workload's box, out of the layout flow, so the node's layout box is the workload's
   * box alone: a diagram can then centre a row of workloads on one line whether or not they have children.
   */
  hangChildren?: boolean;
  className?: string;
  style?: CSSProperties;
}

function WorkloadBox({ part, join, color }: { part: WorkloadNodePart; join: BoxNodeJoin | undefined; color: string | undefined }) {
  const { id, name, subtitle, icon, dashed, metrics, body } = part;
  const hasMetrics = metrics?.queue != null || metrics?.red != null || body != null;
  return (
    <BoxNode
      className="w-full"
      title={name}
      {...(id !== undefined ? { id } : {})}
      {...(subtitle !== undefined ? { subtitle } : {})}
      {...(icon !== undefined ? { icon } : {})}
      {...(color !== undefined ? { style: { borderLeftColor: color } } : {})}
      {...(dashed !== undefined ? { dashed } : {})}
      {...(join !== undefined ? { join } : {})}
    >
      {hasMetrics ? (
        <>
          {metrics?.queue && <QueueStats counts={metrics.queue} />}
          {metrics?.red && <RedLine metrics={metrics.red} />}
          {body}
        </>
      ) : null}
    </BoxNode>
  );
}

/**
 * A workload as a diagram box: its icon, name, colour stripe and metrics, with its parts (`children`) joined
 * underneath as boxes of their own, so each part can carry its own metrics and arrows.
 */
export function WorkloadNode({ workload, hangChildren = false, className, style }: WorkloadNodeProps) {
  const parts = workload.children ?? [];
  const names = new Map<string, number>();
  const childBoxes = parts.map((part, index) => {
    const nameCount = part.id === undefined ? (names.get(part.name) ?? 0) + 1 : 0;
    if (nameCount) names.set(part.name, nameCount);
    const key = part.id === undefined ? JSON.stringify(["name", part.name, nameCount]) : JSON.stringify(["id", part.id]);
    return <WorkloadBox key={key} part={part} join={index === parts.length - 1 ? "top" : "both"} color={part.color ?? workload.color} />;
  });
  return (
    <div className={cn("relative flex flex-col", className)} style={style} data-workload-node="">
      <WorkloadBox part={workload} join={parts.length > 0 ? "bottom" : undefined} color={workload.color} />
      {parts.length > 0 && (hangChildren
        ? <div className="absolute left-0 top-full flex w-full flex-col" data-workload-node-hang="">{childBoxes}</div>
        : childBoxes)}
    </div>
  );
}
