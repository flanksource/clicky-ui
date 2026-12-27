import { useState, type KeyboardEvent, type ReactNode } from "react";
import { AnchoredFilterDialog } from "../../../components/filter-bar-dialog";
import { useAnchoredPopup } from "../../../components/filter-bar-popup";
import { useElementSize } from "../../../hooks/use-element-size";
import { UiChevronDown, UiChevronRight } from "../../../icons";
import { cn } from "../../../lib/utils";
import { duration, type Summary } from "./api";
import { shortOperation } from "./query";
import { clock, durationAxis, marksOf, startMs, timeLabel, type Mark } from "./result-model";

/** Remembers whether the reader keeps the graph open. */
const GRAPH_KEY = "clicky-ui:traces:graph";
const PLOT_HEIGHT = 84;
/** Keeps a mark at either end of the duration axis off the times below and the caption above. */
const PLOT_INSET = 9;
/** Dots closer than this are one mark, in pixels. */
const REACH = 12;
/** Room for one time label and the space around it. */
const TIME_LABEL_WIDTH = 140;
/** The plot's width until it has been laid out. */
const UNMEASURED = 800;

const failed = (traces: Summary[]) => traces.filter(trace => trace.errors > 0).length;
const count = (n: number, noun: string) => `${n.toLocaleString()} ${noun}${n === 1 ? "" : "s"}`;

function describe({ traces }: Mark): { title: string; detail: string } {
  const errors = failed(traces);
  if (traces.length > 1) {
    const times = traces.map(trace => trace.durationMs);
    return {
      title: `${traces.length} traces`,
      detail: `${duration(times.reduce((a, b) => Math.min(a, b), Infinity))} to ${duration(times.reduce((a, b) => Math.max(a, b), -Infinity))}${errors ? `, ${errors} with errors` : ""}. Select to list them.`,
    };
  }
  const trace = traces[0]!;
  return {
    title: shortOperation(trace.operation) || trace.traceId,
    detail: [trace.service, duration(trace.durationMs), count(trace.spanCount, "span"), ...(errors ? [count(trace.errors, "error")] : []), clock(startMs(trace)), trace.traceId.slice(0, 8)].join(" · "),
  };
}

const tone = (traces: Summary[]) =>
  failed(traces) > 0 ? "bg-destructive text-destructive-foreground" : traces.some(trace => trace.spanCount > 1) ? "bg-primary text-primary-foreground" : "bg-muted-foreground text-background";

/**
 * The loaded traces by when they started and how long they took. Traces drawn on top of each other are one mark that
 * lists them. The marks are one tab stop: the arrow keys move between them.
 */
export function Scatter({ traces, onOpen, href, stale = false, summary }: {
  traces: Summary[]; onOpen: (id: string) => void; href: (id: string) => string;
  /** The traces are from an earlier search than the one asked for. */
  stale?: boolean;
  /** Shown at the end of the caption, such as how many traces match in all. */
  summary?: ReactNode;
}) {
  const [shown, setShown] = useState(() => localStorage.getItem(GRAPH_KEY) !== "collapsed");
  const toggle = () => {
    localStorage.setItem(GRAPH_KEY, shown ? "collapsed" : "shown");
    setShown(!shown);
  };
  const starts = traces.map(startMs);
  const from = starts.reduce((a, b) => Math.min(a, b), Infinity);
  const to = starts.reduce((a, b) => Math.max(a, b), -Infinity);
  const errors = failed(traces);
  const legend = [
    ...(errors > 0 ? [["bg-destructive", `${errors} with errors`, "flex"]] : []),
    ["bg-primary", "several spans", "hidden @5xl/traces:flex"], ["bg-muted-foreground", "one span", "hidden @5xl/traces:flex"],
  ];
  return (
    <figure className="shrink-0 rounded-md border border-border px-2 py-1" aria-label="Duration over time">
      <figcaption className="@container/traces flex h-5 items-center gap-3 overflow-hidden whitespace-nowrap text-xs text-muted-foreground">
        <button type="button" aria-expanded={shown} onClick={toggle} className="flex shrink-0 items-center gap-1 rounded font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          {shown ? <UiChevronDown aria-hidden /> : <UiChevronRight aria-hidden />}
          Duration over time
        </button>
        <span className="min-w-0 truncate">{stale ? "earlier results: " : "loaded: "}{count(traces.length, "trace")}<span className="hidden @2xl/traces:inline">, {timeLabel(from, to - from)} to {timeLabel(to, to - from)}</span></span>
        {shown && <span className="flex shrink-0 items-center gap-2">
          {legend.map(([color, label, when]) => <span key={label} className={cn("items-center gap-1", when)}><span aria-hidden className={cn("size-2 rounded-full", color)} />{label}</span>)}
        </span>}
        {summary && <span className="ml-auto shrink-0">{summary}</span>}
      </figcaption>
      {shown && <Plot traces={traces} from={from} span={to - from} onOpen={onOpen} href={href} stale={stale} />}
    </figure>
  );
}

function Plot({ traces, from, span, onOpen, href, stale }: {
  traces: Summary[]; from: number; span: number; onOpen: (id: string) => void; href: (id: string) => string; stale: boolean;
}) {
  const { ref, width: measured } = useElementSize();
  const width = measured || UNMEASURED;
  const { ticks, at } = durationAxis(traces.map(trace => trace.durationMs));
  const rise = (ms: number) => PLOT_INSET + at(ms) * (PLOT_HEIGHT - 2 * PLOT_INSET);
  // Traces that all started together sit mid-axis under one tick.
  const intervals = Math.min(6, Math.max(1, Math.floor(width / TIME_LABEL_WIDTH)));
  const times = span === 0 ? [0.5] : Array.from({ length: intervals + 1 }, (_, index) => index / intervals);
  const marks = marksOf(traces, trace => ({ x: (span === 0 ? 0.5 : (startMs(trace) - from) / span) * width, y: rise(trace.durationMs) }), REACH);
  return <>
    <div className="relative ml-14 mr-3 mt-2" style={{ height: PLOT_HEIGHT }}>
      {ticks.map(ms => (
        <div key={ms} className="absolute inset-x-0 border-t border-border/60" style={{ bottom: rise(ms) }}>
          <span className="absolute right-full -translate-y-1/2 whitespace-nowrap pr-1.5 text-xs tabular-nums text-muted-foreground">{duration(ms)}</span>
        </div>
      ))}
      <Marks key={`${from}/${traces.length}`} measure={ref} marks={marks} width={width} onOpen={onOpen} href={href} stale={stale} />
    </div>
    <div className="relative ml-14 mr-3 h-4 text-xs tabular-nums text-muted-foreground">
      {times.map((fraction, index) => (
        <span key={fraction} data-tick className={cn("absolute whitespace-nowrap", times.length === 1 || (index > 0 && index < times.length - 1) ? "-translate-x-1/2" : index > 0 && "-translate-x-full")} style={{ left: `${fraction * 100}%` }}>
          {timeLabel(from + fraction * span, span)}
        </span>
      ))}
    </div>
  </>;
}

const STEPS: Record<string, (index: number, last: number) => number> = {
  ArrowRight: index => index + 1, ArrowLeft: index => index - 1, Home: () => 0, End: (_, last) => last,
};

function Marks({ measure, marks, width, onOpen, href, stale }: {
  measure: (node: HTMLElement | null) => void; marks: Mark[]; width: number; onOpen: (id: string) => void; href: (id: string) => string; stale: boolean;
}) {
  const [current, setCurrent] = useState(0);
  const [pointed, setPointed] = useState<number>();
  const [listed, setListed] = useState<Summary[]>();
  const popup = useAnchoredPopup(listed !== undefined, open => { if (!open) setListed(undefined); });
  const active = Math.min(current, marks.length - 1);
  const move = (event: KeyboardEvent<HTMLElement>) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(marks.length - 1, step(active, marks.length - 1)));
    setCurrent(next);
    event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-mark]")[next]?.focus();
  };
  const shown = pointed === undefined || listed ? undefined : marks[pointed];
  return (
    <div ref={measure} role="group" aria-label="Traces by start time. Use the arrow keys to move between them." onKeyDown={move} className={cn("absolute inset-0", stale && "opacity-50")}>
      {marks.map((mark, index) => {
        const { traces } = mark;
        const { title, detail } = describe(mark);
        const size = traces.length > 1 ? Math.min(24, 14 + Math.log2(traces.length) * 1.5) : Math.min(14, 6 + Math.log2(Math.max(1, traces[0]!.spanCount)) * 1.2);
        return (
          <button
            key={traces[0]!.traceId}
            type="button"
            data-mark
            tabIndex={index === active ? 0 : -1}
            aria-label={`${title}, ${detail}`}
            {...(traces.length > 1 ? { "aria-haspopup": "dialog" as const } : {})}
            onFocus={() => { setCurrent(index); setPointed(index); }}
            onBlur={() => setPointed(undefined)}
            onMouseEnter={() => setPointed(index)}
            onMouseLeave={() => setPointed(undefined)}
            onClick={event => {
              if (traces.length === 1) return onOpen(traces[0]!.traceId);
              popup.refs.setReference(event.currentTarget);
              setListed(listed === traces ? undefined : traces);
            }}
            className={cn("absolute flex -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full text-[10px] font-medium leading-none tabular-nums opacity-85 hover:z-10 hover:opacity-100 hover:ring-2 hover:ring-ring focus-visible:z-10 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background", tone(traces))}
            style={{ left: mark.x, bottom: mark.y, width: size, height: size }}
          >{traces.length > 1 && traces.length}</button>
        );
      })}
      {shown && <Label mark={shown} width={width} />}
      {listed && (
        <AnchoredFilterDialog popup={popup} label={`${listed.length} traces`} className="max-h-72 w-[26rem] max-w-[calc(100vw-1rem)] overflow-auto rounded-md border border-border bg-popover p-1 text-xs text-popover-foreground shadow-lg outline-none">
          <ul>{listed.toSorted((a, b) => b.durationMs - a.durationMs).map(trace => (
            <li key={trace.traceId}>
              <a href={href(trace.traceId)} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none" onClick={event => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                onOpen(trace.traceId);
              }}>
                <span aria-hidden className={cn("size-2 shrink-0 rounded-full", tone([trace]))} />
                <span className="w-16 shrink-0 text-right tabular-nums">{duration(trace.durationMs)}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{shortOperation(trace.operation) || trace.traceId}</span>
                {trace.errors > 0 && <span className="shrink-0 text-destructive">{count(trace.errors, "error")}</span>}
                <span className="shrink-0 tabular-nums text-muted-foreground">{clock(startMs(trace))}</span>
              </a>
            </li>
          ))}</ul>
        </AnchoredFilterDialog>
      )}
    </div>
  );
}

/** What the mark under the pointer or the focus is, kept inside the plot. */
function Label({ mark, width }: { mark: Mark; width: number }) {
  const { title, detail } = describe(mark);
  const above = mark.y < PLOT_HEIGHT / 2;
  return (
    <div
      role="tooltip"
      className={cn("pointer-events-none absolute z-20 max-w-sm rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md", mark.x > width * 0.75 ? "-translate-x-full" : mark.x > width * 0.25 && "-translate-x-1/2")}
      style={{ left: mark.x, ...(above ? { bottom: mark.y + 16 } : { top: PLOT_HEIGHT - mark.y + 16 }) }}
    >
      <p className="truncate font-medium">{title}</p>
      <p className="truncate text-muted-foreground">{detail}</p>
    </div>
  );
}
