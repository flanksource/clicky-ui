import { describe, expect, it } from "vitest";
import {
  aggregateStatusCounts,
  collapseSingleChildChains,
  collectFrameworks,
  filterTests,
  formatCount,
  formatTestDuration,
  hasFailed,
  hasPending,
  humanizeName,
  STATUS_LABELS,
  outcomeFor,
  statusToneFor,
  sum,
  sumNonTaskTests,
  testStatus,
  totalDuration,
} from "./status";
import type { Test } from "./types";
import { decodeFilterState } from "./filterState";

const leaf = (name: string, flag: Partial<Test>): Test => ({ name, ...flag });

// A suite: one passing + one failing leaf under group A, one running leaf under
// group B, plus a timed-out leaf. Independent expected counts below.
const suite: Test[] = [
  {
    name: "A",
    children: [
      leaf("a-pass", { passed: true, framework: "go test", duration: 5e6 }),
      leaf("a-fail", { failed: true, framework: "ginkgo", duration: 12e6 }),
    ],
  },
  {
    name: "B",
    children: [
      leaf("b-run", { running: true, framework: "fixture" }),
      leaf("b-timeout", { timed_out: true, framework: "fixture" }),
    ],
  },
];

describe("sum", () => {
  it("rolls up leaf verdicts across the whole forest", () => {
    const total = suite.reduce(
      (acc, t) => {
        const s = sum(t);
        acc.total += s.total;
        acc.passed += s.passed;
        acc.failed += s.failed;
        acc.running += s.running;
        acc.timedout += s.timedout;
        return acc;
      },
      { total: 0, passed: 0, failed: 0, running: 0, timedout: 0 },
    );
    expect(total).toEqual({ total: 4, passed: 1, failed: 1, running: 1, timedout: 1 });
  });

  it("prefers an explicit summary over walking children", () => {
    const node: Test = {
      name: "pkg",
      summary: { Total: 9, Passed: 7, Failed: 2, Skipped: 0, Pending: 0, Timedout: 1, Duration: 0 },
      children: [leaf("ignored", { passed: true })],
    };
    expect(sum(node)).toMatchObject({ total: 9, passed: 7, failed: 2, timedout: 1 });
  });

  it("defaults a summary's timedout count to 0 when the field is absent", () => {
    const node: Test = {
      name: "pkg",
      summary: { Total: 3, Passed: 3, Failed: 0, Skipped: 0, Pending: 0, Duration: 0 },
    };
    expect(sum(node)).toMatchObject({ total: 3, passed: 3, timedout: 0 });
  });

  it("counts a timed-out leaf only as timedout, never as its underlying verdict", () => {
    expect(sum(leaf("x", { failed: true, timed_out: true }))).toMatchObject({
      total: 1,
      failed: 0,
      timedout: 1,
    });
  });
});

describe("sumNonTaskTests", () => {
  it("excludes task-framework nodes but keeps their non-task descendants", () => {
    const tree: Test = {
      name: "root",
      framework: "task",
      children: [leaf("real", { passed: true, framework: "go test" })],
    };
    expect(sumNonTaskTests(tree)).toMatchObject({ total: 1, passed: 1 });
  });
});

describe("hasFailed / hasPending", () => {
  it("propagate from any descendant", () => {
    expect(hasFailed(suite[0])).toBe(true);
    expect(hasFailed(suite[1])).toBe(false);
    expect(hasPending(suite[0])).toBe(false);
    expect(hasPending({ name: "p", children: [leaf("q", { pending: true })] })).toBe(true);
  });
});

describe("testStatus", () => {
  it("resolves a single verdict with timed_out taking precedence", () => {
    expect(testStatus(leaf("x", { passed: true }))).toBe("passed");
    expect(testStatus(leaf("x", { failed: true, timed_out: true }))).toBe("timedout");
    expect(testStatus(leaf("x", {}))).toBeNull();
  });
});

describe("statusToneFor / outcomeFor", () => {
  it("map leaf verdicts to semantic tones", () => {
    expect(statusToneFor(leaf("x", { passed: true }))).toBe("success");
    expect(statusToneFor(leaf("x", { failed: true }))).toBe("danger");
    expect(statusToneFor(leaf("x", { skipped: true }))).toBe("neutral");
  });

  it("rolls a container with a failing descendant up to danger", () => {
    expect(statusToneFor(suite[0])).toBe("danger");
    expect(outcomeFor(suite[0])).toBe("failed");
  });
});

describe("formatTestDuration", () => {
  it("renders sub-second as ms and seconds with one decimal", () => {
    expect(formatTestDuration(0)).toBe("");
    expect(formatTestDuration(42e6)).toBe("42ms");
    expect(formatTestDuration(1500e6)).toBe("1.5s");
  });
});

describe("formatCount", () => {
  it("uses raw, k, and M thresholds", () => {
    expect(formatCount(999)).toBe("999");
    expect(formatCount(1500)).toBe("1.5k");
    expect(formatCount(2_000_000)).toBe("2M");
  });
});

describe("humanizeName", () => {
  it("splits Go test names and leaves other frameworks untouched", () => {
    expect(humanizeName("TestParseConfig", "go test")).toBe("Parse Config");
    expect(humanizeName("TestA/handles_empty_input", "go test")).toBe("A / handles empty input");
    expect(humanizeName("should log in", "ginkgo")).toBe("should log in");
  });
});

describe("totalDuration", () => {
  it("uses own duration or sums children", () => {
    expect(totalDuration(suite[0])).toBe(17e6);
    expect(totalDuration(leaf("x", { duration: 3e6 }))).toBe(3e6);
  });
});

describe("collectFrameworks", () => {
  it("returns unique non-task frameworks, sorted", () => {
    expect(collectFrameworks(suite)).toEqual(["fixture", "ginkgo", "go test"]);
  });
});

describe("collapseSingleChildChains", () => {
  it("joins a chain of status-less single-child containers down to the leaf", () => {
    const tree: Test = {
      name: "outer",
      children: [{ name: "inner", children: [leaf("spec", { passed: true })] }],
    };
    const [collapsed] = collapseSingleChildChains([tree]);
    expect(collapsed.name).toBe("outer > inner > spec");
    expect(collapsed.passed).toBe(true);
    expect(collapsed.children).toBeUndefined();
  });

  it("stops collapsing at a container with multiple children", () => {
    const tree: Test = {
      name: "outer",
      children: [
        { name: "group", children: [leaf("p", { passed: true }), leaf("q", { failed: true })] },
      ],
    };
    const [collapsed] = collapseSingleChildChains([tree]);
    expect(collapsed.name).toBe("outer > group");
    expect(collapsed.children?.map((c) => c.name)).toEqual(["p", "q"]);
  });

  it("does not collapse a container that has its own verdict", () => {
    const tree: Test = {
      name: "outer",
      failed: true,
      children: [leaf("only", { failed: true })],
    };
    expect(collapseSingleChildChains([tree])[0].name).toBe("outer");
  });

  it.each([
    ["running", { running: true }],
    ["waiting", { running: true, waiting: true }],
    ["warned", { warned: true }],
    ["timed out", { timed_out: true }],
  ] as const)("keeps a %s step over its one foreach item, with the step's detail", (_, state) => {
    const step: Test = {
      name: "Ping one context",
      ...state,
      detail: { foreach: { count: 1, completed: 0 } },
      children: [leaf("0: uat-zimbabwe", { passed: true })],
    };
    const [kept] = collapseSingleChildChains([step]);
    expect(kept.name).toBe("Ping one context");
    expect(kept.detail).toEqual({ foreach: { count: 1, completed: 0 } });
    expect(kept.children?.map((c) => c.name)).toEqual(["0: uat-zimbabwe"]);
  });
});

describe("aggregateStatusCounts", () => {
  it("rolls up non-task status counts across the whole forest", () => {
    expect(aggregateStatusCounts(suite)).toMatchObject({
      total: 4,
      passed: 1,
      failed: 1,
      running: 1,
      timedout: 1,
    });
  });

  it("excludes task-framework nodes, matching sumNonTaskTests per root", () => {
    const tree: Test = {
      name: "root",
      framework: "task",
      children: [leaf("real", { passed: true, framework: "go test" })],
    };
    expect(aggregateStatusCounts([tree])).toMatchObject({ total: 1, passed: 1 });
  });
});

describe("STATUS_LABELS", () => {
  it("lists every renderable status key exactly once", () => {
    const keys = STATUS_LABELS.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(
      expect.arrayContaining(["failed", "warned", "timedout", "passed", "skipped", "running", "pending"]),
    );
  });
});

describe("filterTests", () => {
  it("keeps only branches with a matching leaf when status is included", () => {
    const result = filterTests(suite, decodeFilterState(["failed"]), new Map());
    expect(result.map((t) => t.name)).toEqual(["A"]);
    expect(result[0].children?.map((c) => c.name)).toEqual(["a-fail"]);
  });

  it("drops excluded statuses", () => {
    const result = filterTests(suite, decodeFilterState(["!passed"]), new Map());
    const names = result.flatMap((t) => t.children?.map((c) => c.name) ?? []);
    expect(names).not.toContain("a-pass");
    expect(names).toContain("a-fail");
  });

  it("returns the input untouched when no filters are set", () => {
    expect(filterTests(suite, new Map(), new Map())).toBe(suite);
  });
});

describe("aborted", () => {
  const aborted = leaf("after-failure", { aborted: true, skipped: true });

  it("counts an aborted skipped leaf once, as aborted, apart from an intentional skip", () => {
    const parent: Test = {
      name: "pkg",
      children: [leaf("ok", { passed: true }), leaf("skip", { skipped: true }), aborted],
    };
    expect(sum(parent)).toMatchObject({ total: 3, passed: 1, aborted: 1, skipped: 1, failed: 0 });
  });

  it("counts an aborted leaf that is not marked skipped", () => {
    expect(sum(leaf("x", { aborted: true }))).toMatchObject({ total: 1, aborted: 1, skipped: 0 });
  });

  it("reads Aborted from a server summary, defaulting to 0", () => {
    const base = { Total: 4, Passed: 1, Failed: 1, Skipped: 0, Pending: 0, Duration: 0 };
    expect(sum({ name: "a", summary: { ...base, Aborted: 2 } }).aborted).toBe(2);
    expect(sum({ name: "b", summary: base }).aborted).toBe(0);
  });

  it("ranks after warned and before skipped", () => {
    expect(testStatus(aborted)).toBe("aborted");
    expect(testStatus(leaf("w", { warned: true, aborted: true }))).toBe("warned");
    expect(testStatus(leaf("f", { failed: true, aborted: true }))).toBe("failed");
    expect(testStatus(leaf("t", { timed_out: true, aborted: true }))).toBe("timedout");
  });

  it("rolls a container with an aborted child up to aborted unless something failed or warned", () => {
    expect(outcomeFor({ name: "p", children: [leaf("ok", { passed: true }), aborted] })).toBe("aborted");
    expect(outcomeFor({ name: "p", children: [leaf("w", { warned: true }), aborted] })).toBe("warned");
    expect(outcomeFor({ name: "p", children: [leaf("f", { failed: true }), aborted] })).toBe("failed");
  });

  it("has a neutral tone and is listed after warned in the filter labels", () => {
    expect(statusToneFor(aborted)).toBe("neutral");
    const keys = STATUS_LABELS.map((l) => l.key);
    expect(keys.indexOf("aborted")).toBe(keys.indexOf("warned") + 1);
  });

  it("filters by the aborted status", () => {
    const tests = [{ name: "pkg", children: [leaf("ok", { passed: true }), aborted] }];
    const kept = filterTests(tests, decodeFilterState(["aborted"]), new Map());
    expect(kept[0]!.children!.map((c) => c.name)).toEqual(["after-failure"]);
  });

  it("does not collapse an aborted leaf into a chain", () => {
    expect(collapseSingleChildChains([aborted])).toEqual([aborted]);
  });
});
