import { ProcessTracePanel, type ProcessNodeRow, type ProcessSampleRow } from "@flanksource/clicky-ui";
import { DemoSection } from "./Section";

const startedAt = "2026-10-01T09:00:00.000Z";
const seenAt = "2026-10-01T09:00:30.000Z";

const process = (pid: number, ppid: number, name: string, command: string, rssBytes: number): ProcessNodeRow & { rssBytes: number } => ({
  key: `${pid}:1`,
  ...(ppid > 1 ? { parentKey: `${ppid}:1` } : {}),
  pid,
  ppid,
  name,
  command,
  cwd: "/work/repo",
  status: "running",
  isRoot: ppid <= 1,
  startedAt,
  lastSeenAt: seenAt,
  cpuPercent: 40,
  rssBytes,
  peakCpuPercent: 160,
  peakRssBytes: rssBytes * 2,
});

const compile = (pid: number, pkg: string) =>
  process(pid, 101, "compile", `/usr/local/go/pkg/tool/linux_amd64/compile -o $WORK/b${pid}/_pkg_.a -p example.com/repo/${pkg}`, 80_000_000);

const nodes = [
  process(100, 1, "make", "make build", 12_000_000),
  process(101, 100, "go", "go build ./...", 420_000_000),
  compile(102, "api"),
  compile(103, "store"),
  compile(104, "web"),
];

const samples: ProcessSampleRow[] = nodes.flatMap((node) =>
  Array.from({ length: 12 }, (_, tick) => ({
    sampledAt: new Date(Date.parse(startedAt) + tick * 1000).toISOString(),
    tick: tick + 1,
    key: node.key,
    pid: node.pid,
    cpuPercent: 20 + ((tick * node.pid) % 80),
    memoryPercent: 2,
    rssBytes: node.rssBytes + tick * 1_000_000,
  })),
);

export function ProcessTraceDemo() {
  return (
    <DemoSection
      id="process-trace"
      title="ProcessTracePanel"
      description="A run's process tree beside the selected process's detail. Read-only: the host adds stack collection and facet refresh."
    >
      <div className="h-[36rem] rounded-md border border-border">
        <ProcessTracePanel nodes={nodes} samples={samples} />
      </div>
    </DemoSection>
  );
}
