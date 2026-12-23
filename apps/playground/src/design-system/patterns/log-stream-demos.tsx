// The log surfaces that keep going past one page, on fixtures: infinite scroll and a live tail.
//
// Rows run oldest-first: a tail that grows upwards puts the newest line at the top and the reader's
// attention at the bottom, and every terminal anyone has ever tailed does the opposite.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  appendTailEvent,
  Button,
  emptyLogTailBuffer,
  Icon,
  isNearTop,
  isPinnedToBottom,
  LogsTable,
  Switch,
  type LogTailBuffer,
} from "@flanksource/clicky-ui";
import { UiArrowDown, UiWarningTriangle } from "@flanksource/clicky-ui/icons";

/* ---------------------------------------------------------------- fixtures */

const SOURCES = [
  {
    pod: "checkout-api-7d9c4f-2xk8n",
    namespace: "storefront",
    logger: "checkout.OrderService",
    thread: "http-nio-8080-exec-3",
  },
  {
    pod: "checkout-api-7d9c4f-lm42q",
    namespace: "storefront",
    logger: "checkout.CartController",
    thread: "http-nio-8080-exec-7",
  },
  {
    pod: "payments-worker-58b6d7-qz7vt",
    namespace: "storefront",
    logger: "payments.StripeGateway",
    thread: "payments-worker-1",
  },
  {
    pod: "inventory-sync-6c4f9b-h8dnp",
    namespace: "warehouse",
    logger: "inventory.StockReconciler",
    thread: "scheduler-2",
  },
] as const;

const LINES = [
  { level: "info", message: "GET /api/v1/cart/8814 200 in 42ms" },
  { level: "info", message: "order 8814 accepted — 3 line items, 129.40 EUR" },
  { level: "debug", message: "pool storefront-primary: 12 in use, 4 idle, 0 waiting" },
  { level: "warn", message: "stripe charge retried after 502 from api.stripe.com (attempt 2 of 3)" },
  { level: "info", message: "reconciled 512 SKUs against the warehouse feed in 1.8s" },
  { level: "error", message: "reservation failed for sku WIDGET-221: 4 requested, 1 on hand" },
] as const;

const FIRST_LINE_AT = Date.parse("2026-08-18T09:14:00.000Z");

/** Indexes a fixture ring, failing rather than handing back a hole. */
function cycle<T>(items: readonly T[], index: number): T {
  const item = items[((index % items.length) + items.length) % items.length];
  if (!item) throw new Error(`fixture index ${index} is out of range`);
  return item;
}

/** One log record in the shape the server sends and logs-normalize reads. */
function logRow(index: number, at: number): Record<string, unknown> {
  const source = cycle(SOURCES, index);
  // Stride 5 is coprime with the six lines, so every level — including the warn
  // and the error — comes round instead of the ring settling on two of them.
  const line = cycle(LINES, index * 5 + 1);
  return {
    timestamp: new Date(at).toISOString(),
    level: line.level,
    message: line.message,
    pod: source.pod,
    namespace: source.namespace,
    logger: source.logger,
    thread: source.thread,
  };
}

const PAGE_SIZE = 25;
const TOTAL_ROWS = 137;
const PAGE_LATENCY_MS = 450;

const ARCHIVE = Array.from({ length: TOTAL_ROWS }, (_, index) =>
  logRow(index, FIRST_LINE_AT + index * 1_400),
);

/* ---------------------------------------------------------- infinite scroll */

// The rows the reader has are the pages already fetched, so `hasMore` and
// `loading` are the server's facts and not something derivable from the array —
// which is the whole reason DataTableInfinite asks for them rather than counting.
export function InfiniteScrollDemo() {
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef<number | undefined>(undefined);
  const rows = useMemo(() => ARCHIVE.slice(0, pages * PAGE_SIZE), [pages]);
  const hasMore = rows.length < ARCHIVE.length;

  const onLoadMore = useCallback(() => {
    setLoading(true);
    // A real page costs a round trip, and the interesting states of this control
    // are the ones that only exist while one is outstanding.
    inFlight.current = window.setTimeout(() => {
      setPages((current) => current + 1);
      setLoading(false);
    }, PAGE_LATENCY_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(inFlight.current), []);

  return (
    <div className="space-y-2">
      <LogsTable
        logs={rows}
        defaultSort={{ key: "timestamp", dir: "asc" }}
        manualSort
        infinite={{ hasMore, loading, onLoadMore }}
        scrollContainerClassName="max-h-[26rem]"
        showFullscreenControl={false}
        filterBarProps={{
          trailing: (
            <span className="text-xs tabular-nums text-muted-foreground">
              {rows.length} of {ARCHIVE.length} lines · page {pages}
              {loading ? " · fetching…" : ""}
            </span>
          ),
        }}
      />
      <p className="text-xs text-muted-foreground">
        Scrolling to the end asks for the next {PAGE_SIZE} lines and appends them; the request takes{" "}
        {PAGE_LATENCY_MS}ms, and the table must not ask again while it is in flight.
      </p>
    </div>
  );
}

/* ----------------------------------------------------------------- live tail */

const TAIL_CAP = 60;
const TAIL_INTERVAL_MS = 700;
// A follow session's sequences are the server's own — they resume where the
// last one left off and never restart at 1, which is exactly what the tail
// accumulator must not assume.
const FIRST_SEQUENCE = 4096;
const BOTTOM_THRESHOLD_PX = 48;
const TOP_THRESHOLD_PX = 24;

export function LiveTailDemo() {
  const [buffer, setBuffer] = useState<LogTailBuffer>(emptyLogTailBuffer);
  const [following, setFollowing] = useState(true);
  const [pinned, setPinned] = useState(true);
  const [atTop, setAtTop] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const emitted = useRef(0);

  // The synthetic source stands in for `event:` frames off the session stream;
  // the accumulator is the real one, so the cap and the dropped count here
  // behave exactly as they will against a server.
  useEffect(() => {
    if (!following) return;
    const timer = window.setInterval(() => {
      const index = emitted.current;
      emitted.current += 1;
      setBuffer((prev) =>
        appendTailEvent(
          prev,
          {
            sessionId: "sess-play",
            sequence: FIRST_SEQUENCE + index,
            row: logRow(index, Date.now()),
          },
          TAIL_CAP,
        ),
      );
    }, TAIL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [following]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      setPinned(isPinnedToBottom(el, BOTTOM_THRESHOLD_PX));
      setAtTop(isNearTop(el.scrollTop, TOP_THRESHOLD_PX));
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  // Reading is the priority: rows keep arriving while the reader is scrolled up,
  // they just stop moving the viewport until the tail is re-pinned.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && pinned) el.scrollTop = el.scrollHeight;
  }, [buffer.rows, pinned]);

  const scrollToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    setPinned(true);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  return (
    <div className="space-y-2">
      {/* The cap is what keeps a tail that runs all afternoon from ending the tab,
          but a shorter list is a claim about the run as much as about memory — so
          it is said at the top of the buffer, where the missing lines would be,
          and only once the reader has scrolled far enough to be looking for them. */}
      {atTop && buffer.dropped > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-500">
          <Icon icon={UiWarningTriangle} className="size-3.5 shrink-0" />
          {buffer.dropped} earlier {buffer.dropped === 1 ? "line is" : "lines are"} no longer held —
          the tail keeps the newest {TAIL_CAP}.
        </p>
      )}

      <div className="relative">
        <LogsTable
          logs={buffer.rows}
          defaultSort={{ key: "timestamp", dir: "asc" }}
          manualSort
          scrollContainerRef={scrollRef}
          scrollContainerClassName="max-h-[26rem]"
          showFullscreenControl={false}
          filterBarProps={{
            trailing: (
              <div className="flex items-center gap-3">
                <Switch checked={following} onChange={setFollowing} label="Follow" />
                <span className="text-xs tabular-nums text-muted-foreground">
                  {following ? "streaming" : "stopped"} · {buffer.rows.length} held
                  {buffer.lastSequence === null ? "" : ` · seq ${buffer.lastSequence}`}
                </span>
              </div>
            ),
          }}
        />

        {!pinned && buffer.rows.length > 0 && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label="Scroll to latest"
            onClick={scrollToLatest}
            className="absolute bottom-4 left-1/2 -translate-x-1/2 gap-1.5 rounded-full shadow-md"
          >
            <Icon icon={UiArrowDown} className="size-3.5" />
            Latest
          </Button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Follow appends a line every {TAIL_INTERVAL_MS}ms. Scroll up and the view stops chasing the
        bottom; the Latest button re-pins it. Against a server the same toggle opens and DELETEs a
        follow session — the session is a websocket to Loki or a stream to the kubelet, and the
        server caps how many exist at once.
      </p>
    </div>
  );
}
