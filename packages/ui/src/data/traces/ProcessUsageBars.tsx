import { UiChip, UiMemoryStick } from "../../icons";
import { formatBytes } from "../../lib/format";
import { ProgressBars, type ProgressBarsUnit } from "../ProgressBars";
import { formatCpuPercent, formatRss } from "./process-tree";
import type { ProcessNodeRow } from "./types";

const GiB = 1024 ** 3;

/** One bar per core (100% CPU), captioned as a CPU %. */
const CPU_UNIT: ProgressBarsUnit = { perBar: 100, label: "", barLabel: "core", format: (cores) => formatCpuPercent(cores * 100) };

/** One bar per GB of RSS, captioned in the readable byte size. */
const RSS_UNIT: ProgressBarsUnit = { perBar: GiB, label: "", barLabel: "GB", format: (gb) => formatBytes(gb * GiB) };

export function ProcessUsageBars({ row, memoryPercent }: { row: ProcessNodeRow; memoryPercent: number | undefined }) {
  return <div className="flex shrink-0 items-center gap-3">
    <ProgressBars variant="cell" orientation="vertical" showLabel={false} icon={UiChip} unit={CPU_UNIT}
      title={`CPU for pid ${row.pid}`} usage={row.cpuPercent ?? undefined}
      hoverFooter={`Peak ${formatCpuPercent(row.peakCpuPercent)} · one bar per core`} />
    <ProgressBars variant="cell" orientation="vertical" showLabel={false} icon={UiMemoryStick} unit={RSS_UNIT}
      title={`RAM for pid ${row.pid}`} usage={row.rssBytes}
      hoverFooter={`Peak ${formatRss(row.peakRssBytes)}${memoryPercent === undefined ? "" : ` · ${memoryPercent.toFixed(1)}% of host RAM`} · one bar per GB`} />
  </div>;
}
