import { describe, expect, it, vi } from "vitest";
import { clockTime, policySummary, readQuery, readStepDetail, splitExecutionDetail, stepKindCopy, waitDecidedBy, type StepDetail } from "./stepKind";

const STEP = { id: "plan", kind: "todo_prompt" };

const POLICY = {
  until: "todo.status == 'review'",
  failWhen: "todo.status in ['failed','ask']",
  interval: "1s",
  backoff: { factor: 1.5, max: "10s" },
  jitter: "20%",
  timeout: "3m",
};

const WAIT = {
  policy: POLICY,
  outcome: "satisfied",
  durationMs: 3250,
  outputs: { todo: { status: "review" } },
};

function stepOf(detail: unknown): StepDetail {
  const result = readStepDetail(detail);
  if (result.kind !== "step") throw new Error(`expected a step detail, got ${result.kind}`);
  return result.step;
}

describe("readStepDetail", () => {
  it.each([
    ["no detail", undefined],
    ["null detail", null],
    ["a detail without a step", { cel_trace: "cel: x == 1" }],
    ["an array", [{ step: STEP }]],
  ])("reports none for %s", (_name, detail) => {
    expect(readStepDetail(detail)).toEqual({ kind: "none" });
  });

  it("reads every contract field and leaves the rest of the detail untouched", () => {
    const detail = {
      step: STEP,
      outputs: { plan: { content: "greet/greet.go" } },
      exports: { TODO_ID: { value: "a1b2c3", step: "todo" }, TODO_URL: { value: "http://127.0.0.1:9092/todos/a1b2c3", step: "todo" } },
      wait: WAIT,
      attempts: [
        { attempt: 1, status: "failed", error: "admission refused", durationMs: 2100 },
        { attempt: 2, status: "passed", durationMs: 41000 },
      ],
      background: true,
      events: [{ type: "alert", text: "Session error", detail: "launch failed" }],
      cel_trace: "cel: plan.content.contains('greet/greet.go')",
      run: { id: "r1" },
    };
    expect(stepOf(detail)).toEqual({
      step: STEP,
      outputs: { plan: { content: "greet/greet.go" } },
      exports: [
        { name: "TODO_ID", value: "a1b2c3", step: "todo" },
        { name: "TODO_URL", value: "http://127.0.0.1:9092/todos/a1b2c3", step: "todo" },
      ],
      wait: WAIT,
      attempts: [
        { attempt: 1, status: "failed", error: "admission refused", durationMs: 2100 },
        { attempt: 2, status: "passed", durationMs: 41000 },
      ],
      events: [{ type: "alert", text: "Session error", detail: "launch failed" }],
      background: true,
      rest: { cel_trace: "cel: plan.content.contains('greet/greet.go')", run: { id: "r1" } },
    });
  });

  it("defaults the collections to empty and leaves outputs and wait unset", () => {
    expect(stepOf({ step: STEP })).toEqual({ step: STEP, exports: [], attempts: [], events: [], background: false, rest: {} });
  });

  it.each([
    ["a step without a kind", { step: { id: "x" } }, "detail.step.kind must be a string"],
    ["a wait outcome outside the contract", { step: STEP, wait: { ...WAIT, outcome: "stuck" } }, 'detail.wait.outcome must be one of satisfied, failed, timeout (got "stuck")'],
    ["a wait without elapsed time", { step: STEP, wait: { ...WAIT, durationMs: undefined } }, "detail.wait.durationMs must be a number"],
    ["a wait with negative elapsed time", { step: STEP, wait: { ...WAIT, durationMs: -1 } }, "detail.wait.durationMs must be non-negative"],
    ["an export without an origin step", { step: STEP, exports: { TODO_ID: { value: "a1" } } }, "detail.exports.TODO_ID.step must be a string"],
    ["an attempt without a status", { step: STEP, attempts: [{ attempt: 1 }] }, "detail.attempts[0].status must be a string"],
    ["duplicate attempt numbers", { step: STEP, attempts: [{ attempt: 1, status: "failed" }, { attempt: 1, status: "passed" }] }, "detail.attempts[1].attempt must be the sequence number 2"],
    ["an invalid attempt result", { step: STEP, attempts: [{ attempt: 1, status: "failed", result: { name: 4 } }] }, "detail.attempts[0].result.name must be a string"],
    ["an attempt result whose detail is not an object", { step: STEP, attempts: [{ attempt: 1, status: "running", result: { name: "run", detail: "waiting" } }] }, "detail.attempts[0].result.detail must be an object"],
    ["an event of an unknown type", { step: STEP, events: [{ type: "toast" }] }, 'detail.events[0].type must be one of alert, console, pageerror, response (got "toast")'],
    ["a background flag that is not a boolean", { step: STEP, background: "yes" }, "detail.background must be a boolean"],
  ])("reports %s as invalid, naming the field", (_name, detail, error) => {
    expect(readStepDetail(detail)).toEqual({ kind: "invalid", error });
  });
});

describe("clockTime", () => {
  it.each([
    ["2026-10-14T09:00:04Z", "09:00:04"],
    ["2026-10-14T09:00:04.500+03:00", "09:00:04"],
    ["09:00", "09:00"],
  ])("reads %s as %s without converting the zone", (at, shown) => {
    expect(clockTime(at)).toBe(shown);
  });
});

describe("policySummary", () => {
  it("joins the schedule parts in reading order", () => {
    expect(policySummary(POLICY)).toBe("every 1s · backoff ×1.5 up to 10s · jitter ±20% · timeout 3m");
  });

  it("omits what the policy leaves unset", () => {
    expect(policySummary({ until: "x", timeout: "30s" })).toBe("timeout 30s");
  });
});

/** The sections with every deferred body written out. */
const written = (step: StepDetail) =>
  stepKindCopy(step).map((section) => ({ ...section, body: typeof section.body === "function" ? section.body() : section.body }));

describe("stepKindCopy", () => {
  it("does not serialize the outputs or the wait until a body is read", () => {
    const toJSON = vi.fn(() => ({ rows: 1 }));
    const step = stepOf({ step: STEP, wait: WAIT });
    const sections = stepKindCopy({ ...step, outputs: { toJSON }, wait: { ...step.wait!, outputs: { toJSON } } });
    expect(toJSON).not.toHaveBeenCalled();
    expect(sections.map((section) => (section.body as () => string)())).toEqual([
      JSON.stringify({ rows: 1 }, null, 2),
      expect.stringContaining('outputs: {"rows":1}'),
    ]);
  });

  it("lays out wait, attempts, exports and events as brief sections", () => {
    const step = stepOf({
      step: STEP,
      wait: WAIT,
      attempts: [{ attempt: 1, status: "failed", error: "admission refused", durationMs: 2100 }],
      exports: { TODO_ID: { value: "a1b2c3", step: "todo" } },
      events: [{ type: "response", url: "/api/todos/item", status: 500 }],
    });
    expect(written(step)).toEqual([
      {
        title: "Wait",
        body: [
          "outcome: satisfied",
          "elapsed: 3.3s",
          "policy: every 1s · backoff ×1.5 up to 10s · jitter ±20% · timeout 3m",
          "until: todo.status == 'review'",
          "failWhen: todo.status in ['failed','ask']",
          'outputs: {"todo":{"status":"review"}}',
        ].join("\n"),
      },
      { title: "Attempts", body: "#1 failed 2.1s — admission refused" },
      { title: "Exports", body: "TODO_ID=a1b2c3 (from todo)" },
      { title: "Events", body: "[response] 500 /api/todos/item" },
    ]);
  });

  it("is empty for a step that carries none of them", () => {
    expect(stepKindCopy(stepOf({ step: STEP }))).toEqual([]);
  });
});

describe("wait expression and cause", () => {
  const CAUSE = "aimock: no scenario rule matched this request\n  model: gpt-5";

  it("reads the deciding expression and the multi-line cause", () => {
    const { wait } = stepOf({ step: STEP, wait: { ...WAIT, outcome: "failed", expression: POLICY.failWhen, cause: CAUSE } });
    expect(wait).toMatchObject({ expression: POLICY.failWhen, cause: CAUSE });
  });

  it("treats both as absent for an older payload", () => {
    const { wait } = stepOf({ step: STEP, wait: WAIT });
    expect(wait).not.toHaveProperty("expression");
    expect(wait).not.toHaveProperty("cause");
  });

  it.each(["expression", "cause"])("reports a non-string %s by path", (field) => {
    expect(readStepDetail({ step: STEP, wait: { ...WAIT, [field]: 3 } })).toEqual({
      kind: "invalid",
      error: `detail.wait.${field} must be a string`,
    });
  });

  it.each([
    { expression: POLICY.failWhen, outcome: "failed", decided: "failWhen" },
    { expression: POLICY.until, outcome: "timeout", decided: "until" },
    { expression: undefined, outcome: "failed", decided: "failWhen" },
    { expression: undefined, outcome: "timeout", decided: "until" },
    { expression: undefined, outcome: "satisfied", decided: "until" },
  ])("names $decided as the deciding condition for $outcome with expression $expression", ({ expression, outcome, decided }) => {
    const { wait } = stepOf({ step: STEP, wait: { ...WAIT, outcome, ...(expression ? { expression } : {}) } });
    expect(waitDecidedBy(wait!)).toBe(decided);
  });

  it("adds the deciding expression and the cause to the brief", () => {
    const body = written(stepOf({ step: STEP, wait: { ...WAIT, outcome: "failed", expression: POLICY.failWhen, cause: CAUSE } }))[0]!.body;
    expect(body).toContain(`decided by: ${POLICY.failWhen}`);
    expect(body).toContain(`cause: ${CAUSE}`);
  });
});

describe("splitExecutionDetail", () => {
  it("moves the execution node fields into the header and drops the internal key", () => {
    expect(
      splitExecutionDetail({
        key: "internal", name: "watch", kind: "command", state: "passed",
        origin: { file: "a.fixture.yaml", section_path: "s", kind: "step", row_index: 2 },
        started_at: "2026-10-18T09:00:04Z", finished_at: "2026-10-18T09:00:08Z", duration: 4e9, error: "boom", extra: 1,
      }),
    ).toEqual({
      header: {
        kind: "command", state: "passed", file: "a.fixture.yaml", sectionPath: "s", rowIndex: 2,
        startedAt: "2026-10-18T09:00:04Z", finishedAt: "2026-10-18T09:00:08Z", durationNs: 4e9, error: "boom",
      },
      rest: { extra: 1 },
    });
  });

  it("leaves a field of the wrong type in the raw rest instead of hiding it", () => {
    expect(splitExecutionDetail({ state: 3 })).toEqual({ header: {}, rest: { state: 3 } });
  });
});

const TEMPLATE = "SELECT 1";
const SESSION = { engine: "sqlserver", sessionId: 57, server: "db01", database: "app", user: "reporter", page: 2 };
const SAMPLE = { sampledAt: "2026-11-09T10:00:10Z", engine: "sqlserver", sessionId: 57, cpuMs: 9000, logicalReads: 120000, waitType: "LCK_M_S", blockedBy: 61, blocked: true, sql: "SELECT 1" };

function queryOf(record: Record<string, unknown>) {
  const result = readQuery({ query: { template: TEMPLATE, ...record } });
  return result.kind === "query" ? result.query : result;
}

describe("readQuery session and diagnose", () => {
  it("reads the session, the samples, the dropped count and the diagnose error", () => {
    expect(queryOf({ session: SESSION, diagnose: [SAMPLE], diagnoseDropped: 3, diagnoseError: "no VIEW SERVER STATE" })).toEqual({
      template: TEMPLATE, session: SESSION, diagnose: [SAMPLE], diagnoseDropped: 3, diagnoseError: "no VIEW SERVER STATE",
    });
  });

  it("reads a sample that omits every key but sampledAt, engine and sessionId", () => {
    const minimal = { sampledAt: SAMPLE.sampledAt, engine: "postgres", sessionId: 4121 };
    expect(queryOf({ diagnose: [minimal] })).toEqual({ template: TEMPLATE, diagnose: [minimal] });
  });

  it("leaves session and diagnose absent when the record has none (or a null diagnose)", () => {
    expect(queryOf({ diagnose: null })).toEqual({ template: TEMPLATE });
  });

  it.each([
    ["session.sessionId", { session: { ...SESSION, sessionId: "57" } }, "detail.query.session.sessionId must be a number"],
    ["session.engine", { session: { sessionId: 1 } }, "detail.query.session.engine must be a string"],
    ["sample.cpuMs", { diagnose: [{ ...SAMPLE, cpuMs: "9000" }] }, "detail.query.diagnose[0].cpuMs must be a number"],
    ["sample.blocked", { diagnose: [SAMPLE, { ...SAMPLE, blocked: 1 }] }, "detail.query.diagnose[1].blocked must be a boolean"],
    ["sample.sampledAt", { diagnose: [{ ...SAMPLE, sampledAt: undefined }] }, "detail.query.diagnose[0].sampledAt must be a string"],
    ["diagnose", { diagnose: {} }, "detail.query.diagnose must be an array"],
    ["diagnoseDropped", { diagnoseDropped: "3" }, "detail.query.diagnoseDropped must be a number"],
  ])("reports a wrong-typed %s by path", (_name, record, error) => {
    expect(queryOf(record)).toEqual({ kind: "invalid", error });
  });
});
