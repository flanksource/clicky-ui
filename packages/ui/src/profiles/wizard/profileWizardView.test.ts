import { describe, expect, it } from "vitest";
import { validateProfileParams } from "../fields/profileParamModel";
import type { ProfileWizardDraft } from "./profileWizardModel";
import { profileView, profileViewUnavailable, sampleDescribes, suggestedProfileView, withoutViewBindings, withProfileView } from "./profileWizardView";

const logs = [
  { name: "body", type: "json" },
  { name: "id", type: "number" },
  { name: "level", type: "string" },
  { name: "message", type: "string" },
  { name: "timestamp", type: "datetime" },
];
const spans = [
  { name: "trace_id" }, { name: "span_id" }, { name: "service" }, { name: "operation" },
  { name: "started_at", type: "datetime" }, { name: "duration_ms", type: "number" },
];
const draft = (columns: ProfileWizardDraft["columns"], type = "postgres"): ProfileWizardDraft => ({
  profile: "p", query: "SELECT * FROM t", columns, provider: { type, connection: "connection://a/b" },
});

describe("the view a wizard profile opens in", () => {
  it("is suggested from the sampled fields, and says what a view is missing", () => {
    expect([suggestedProfileView(logs), suggestedProfileView(spans), suggestedProfileView([{ name: "a" }])]).toEqual(["logs", "traces", "table"]);
    expect(profileViewUnavailable("traces", logs)).toBe("Needs trace_id, span_id, duration_ms, service, operation");
    expect(profileViewUnavailable("logs", [{ name: "message" }])).toBe("Needs a date/time field");
  });

  it("gives logs reading order, newest first, and a bounded time window on SQL", () => {
    const next = withProfileView(draft(logs), "logs");
    expect(next.render).toBe("logs");
    expect(next.columns?.map((column) => column.name)).toEqual(["timestamp", "level", "message", "body", "id"]);
    expect(next.order).toEqual([{ column: "timestamp", desc: true }, { column: "id", unique: true }]);
    expect(next.params).toEqual([
      { name: "from", label: "From", type: "datetime", role: "time-from", default: "now-1h", field: "timestamp" },
      { name: "to", label: "To", type: "datetime", role: "time-to", field: "timestamp" },
    ]);
  });

  it("maps a trace's start and breaks ties by span", () => {
    expect(withProfileView(draft(spans), "traces")).toMatchObject({
      render: "traces",
      spans: { startedAt: { source: "started_at" } },
      order: [{ column: "started_at", desc: true }, { column: "span_id", unique: true }],
    });
  });

  it("adds no window a provider cannot bind, and no order without a unique column", () => {
    const next = withProfileView(draft(logs.filter((column) => column.name !== "id"), "opensearch"), "logs");
    expect(next).not.toHaveProperty("params");
    expect(next).not.toHaveProperty("order");
  });

  it("binds nothing to the old columns while a new query is unsampled", () => {
    const next = withoutViewBindings(withProfileView(draft(logs), "logs"));
    expect(next.render).toBe("logs");
    expect(next).not.toHaveProperty("params");
    expect(next).not.toHaveProperty("order");
  });

  it("keeps a window the author declared, and adds no second one", () => {
    const since = { name: "since", type: "datetime" as const, role: "time-from" as const, default: "now-6h" };
    const authored = { ...draft(logs), params: [since] };
    expect(withProfileView(authored, "table").params).toEqual([since]);
    expect(withProfileView(authored, "logs").params).toEqual([since]);
  });

  it("takes a sample only for the query and connection it was read from", () => {
    const sampled = draft(logs);
    expect(sampleDescribes(sampled, { ...sampled, profile: "renamed", columns: [] })).toBe(true);
    expect(sampleDescribes(sampled, { ...sampled, query: "SELECT * FROM other" })).toBe(false);
    expect(sampleDescribes(sampled, { ...sampled, provider: { type: "postgres", connection: "connection://a/c" } })).toBe(false);
  });

  it("saves parameters the profile editor accepts", () => {
    expect(validateProfileParams(withProfileView(draft(logs), "logs").params, "postgres")).toBeNull();
  });

  it("takes the view's settings back out for a table, keeping the author's own params", () => {
    const own = { name: "tenant", type: "string" as const };
    const back = withProfileView(withProfileView({ ...draft(logs), params: [own] }, "logs"), "table");
    expect(profileView(back)).toBe("table");
    expect(back.params).toEqual([own]);
    expect(back).not.toHaveProperty("order");
  });
});
