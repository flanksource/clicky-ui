import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QueueStats, RedLine } from "./FlowMetrics";
import { WorkloadNode, type WorkloadNodeWorkload } from "./WorkloadNode";

const CONSUMER: WorkloadNodeWorkload = {
  id: "api3",
  name: "api3",
  color: "#6DB33F",
  metrics: {
    red: { requests: 42, errorRate: 1.9, errorBreach: true, duration: { avg: 210, p95: 640, max: 1900 }, direction: "consume", label: "consume" },
  },
  children: [
    { id: "callback", name: "/d365/processSchemeCreate", metrics: { red: { requests: 41, errorRate: 0.2, duration: { avg: 45, p95: 120, max: 380 } } } },
    { id: "health", name: "/actuator/health" },
  ],
};

function boxJoins(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>("[data-box-node]")].map((box) => [box.id, box.dataset.join ?? "none"]);
}

describe("WorkloadNode", () => {
  it("joins each child under the workload: the first box joins below, middle children both ways, the last above", () => {
    const { container } = render(<WorkloadNode workload={CONSUMER} />);
    expect(boxJoins(container)).toEqual([["api3", "bottom"], ["callback", "both"], ["health", "top"]]);
  });

  it("gives a part without its own colour the workload's stripe colour, and keeps a part's own colour", () => {
    const workload: WorkloadNodeWorkload = { ...CONSUMER, children: [{ id: "inherits", name: "a" }, { id: "own", name: "b", color: "#2563eb" }] };
    const { container } = render(<WorkloadNode workload={workload} />);
    const stripes = [...container.querySelectorAll<HTMLElement>("[data-box-node]")].map((box) => box.style.borderLeftColor);
    expect(stripes).toEqual(["rgb(109, 179, 63)", "rgb(109, 179, 63)", "rgb(37, 99, 235)"]);
  });

  it("draws a workload without children as one unjoined box", () => {
    const { container } = render(<WorkloadNode workload={{ id: "hub", name: "Integration Hub" }} />);
    expect(boxJoins(container)).toEqual([["hub", "none"]]);
  });

  it("hangs the children out of the layout flow when asked", () => {
    const { container } = render(<WorkloadNode workload={CONSUMER} hangChildren />);
    const hung = container.querySelector("[data-workload-node-hang]");
    expect([...(hung?.querySelectorAll("[data-box-node]") ?? [])].map((box) => box.id)).toEqual(["callback", "health"]);
  });

  it("keeps id-less parts mounted when other named parts move ahead of them", () => {
    const first = { name: "listener", body: <input aria-label="Listener value" /> };
    const second = { name: "port" };
    const { rerender } = render(<WorkloadNode workload={{ ...CONSUMER, children: [first, second] }} />);
    const input = screen.getByRole("textbox", { name: "Listener value" });

    rerender(<WorkloadNode workload={{ ...CONSUMER, children: [second, first] }} />);
    expect(screen.getByRole("textbox", { name: "Listener value" })).toBe(input);
  });

  it("renders each box's RED metrics: the direction arrow leads a consume rate and a breached error rate is flagged", () => {
    render(<WorkloadNode workload={CONSUMER} />);
    expect(screen.getByTitle("consume rate").textContent).toBe("42/min");
    const errors = screen.getAllByTitle("error rate").map((node) => [node.textContent, node.getAttribute("data-breach")]);
    expect(errors).toEqual([["1.9%", "true"], ["0.2%", null]]);
  });

  it("draws a part's body inside its own box, after its metrics", () => {
    const workload: WorkloadNodeWorkload = {
      id: "queue",
      name: "CreateScheme.Out",
      metrics: { queue: { size: 3 } },
      body: <span data-testid="resends">84 resends</span>,
      children: [{ id: "child", name: "child", body: <span data-testid="child-body">child row</span> }],
    };
    const { container } = render(<WorkloadNode workload={workload} />);
    const queueBox = container.querySelector<HTMLElement>("#queue");
    const rows = [...(queueBox?.querySelectorAll("[data-queue-stats], [data-testid]") ?? [])].map((node) => node.getAttribute("data-testid") ?? "queue-stats");
    expect([rows, screen.getByTestId("child-body").closest("[data-box-node]")?.id]).toEqual([["queue-stats", "resends"], "child"]);
  });
});

describe("QueueStats", () => {
  it("labels enqueued and dequeued in muted lowercase when labelled", () => {
    render(<QueueStats counts={{ size: 7, enqueued: 1215, dequeued: 1208, per: "", labelled: true }} />);
    const stats = [...document.querySelectorAll("[data-queue-stat]")].map((node) => node.textContent);
    expect(stats).toEqual(["7", "enqueued1,215", "dequeued1,208"]);
  });
});

describe("RedLine", () => {
  const duration = { avg: 95, p95: 310, max: 870 };

  it("hides a zero error rate", () => {
    render(<RedLine metrics={{ requests: 41, errorRate: 0, duration }} />);
    expect(screen.queryByTitle("error rate")).toBeNull();
  });

  it("ends the latency bar at the scale step holding the average and fills it linearly", () => {
    const { container } = render(<RedLine metrics={{ requests: 41, errorRate: 0, duration: { avg: 210, p95: 640, max: 1900 } }} />);
    expect(container.querySelector("[data-latency-scale-max]")?.textContent).toBe("1s");
    expect(container.querySelector<HTMLElement>("[data-latency-fill]")?.style.width).toBe("21%");
    expect(container.querySelector("[data-latency-tick=max]")?.getAttribute("data-latency-overflow")).toBe("true");
  });

  it("draws requests and errors without a latency bar when no duration was measured", () => {
    const { container } = render(<RedLine metrics={{ requests: 131, per: "", errorRate: 2.3, errorBreach: true }} />);
    expect([screen.getByTitle("requests").textContent, screen.getByTitle("error rate").textContent, container.querySelector("[data-latency]")]).toEqual(["131", "2.3%", null]);
  });

  it("labels requests and errors in muted lowercase when labelled, and lists the error status codes in the errors metric", () => {
    const errorCodes = [{ status: "401", count: 2 }, { status: "503", count: 1 }];
    render(<RedLine metrics={{ requests: 128, per: "", errorRate: 2.3, errorBreach: true, errorCodes, labelled: true }} />);
    const text = (title: string) => screen.getByTitle(title).textContent;
    const labels = [...document.querySelectorAll("[data-red-label]")].map((node) => [node.textContent, node.className.includes("text-muted-foreground")]);
    expect([text("requests"), text("error rate"), labels]).toEqual(["req128", "errors2.3%401×2503×1", [["req", true], ["errors", true]]]);
  });

  it("draws the errors metric for error status codes even when the error rate is zero", () => {
    render(<RedLine metrics={{ requests: 5, errorRate: 0, errorCodes: [{ status: "400", count: 1 }] }} />);
    expect(screen.getByTitle("error rate").textContent).toBe("400×1");
  });

  it("rejects a latency whose percentiles are out of order", () => {
    expect(() => render(<RedLine metrics={{ requests: 1, errorRate: 0, duration: { avg: 500, p95: 100, max: 900 } }} />)).toThrow("avg <= p95 <= max");
  });
});
