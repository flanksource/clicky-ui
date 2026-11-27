import { describe, expect, it, vi } from "vitest";
import { jvmOperationClient, type JvmOperationCall } from "./operation-client";

function clientReturning(result: unknown) {
  const call = vi.fn<JvmOperationCall>().mockResolvedValue(result);
  return { call, client: jvmOperationClient(call) };
}

describe("jvmOperationClient", () => {
  it("sends reads without mutation and writes with mutation", async () => {
    const { call, client } = clientReturning({ applied: true });
    await client.writeMBeanAttribute({ objectName: "acme:type=Cache", attribute: "Size", value: "10" });
    await client.invokeMBean({ objectName: "java.lang:type=Memory", operation: "gc", signature: [], args: [] });
    call.mockResolvedValueOnce(["java.lang:type=Memory"]);
    await client.searchMBeans("java.lang:*");
    expect(call.mock.calls).toEqual([
      ["jvm.jmx.write", { objectName: "acme:type=Cache", attribute: "Size", value: "10" }, { allowMutation: true }],
      ["jvm.jmx.invoke", { objectName: "java.lang:type=Memory", operation: "gc", signature: [], args: [] }, { allowMutation: true }],
      ["jvm.jmx.search", { pattern: "java.lang:*" }, { allowMutation: false, signal: undefined }],
    ]);
  });

  it("unwraps the attribute list from jvm.jmx.read", async () => {
    const { client } = clientReturning({ objectName: "acme:type=Cache", attributes: [{ name: "Size", value: 3 }] });
    expect(await client.readMBeanAttributes("acme:type=Cache")).toEqual([{ name: "Size", value: 3 }]);
  });

  it("defaults missing notifications on jvm.jmx.info", async () => {
    const { client } = clientReturning({ objectName: "acme:type=Cache", className: "Cache", attributes: [], operations: [] });
    expect(await client.mbeanInfo("acme:type=Cache")).toEqual({
      objectName: "acme:type=Cache",
      className: "Cache",
      attributes: [],
      operations: [],
      notifications: [],
    });
  });

  it("keeps only the known status fields", async () => {
    const { client } = clientReturning({ allowMutation: false, instrumentation: true, observers: {} });
    expect(await client.status()).toEqual({ allowMutation: false, instrumentation: true });
  });

  describe("patches", () => {
    const calledOperations = (call: ReturnType<typeof clientReturning>["call"]) => call.mock.calls.map(([operation]) => operation);
    const PATCH = { class: "com.example.A", loader: "app", patched: true, digest: "d1" };

    it("carries the register jvm.status reports while instrumented", async () => {
      const { client } = clientReturning({ allowMutation: true, instrumentation: true, patches: [{ ...PATCH, leaseExpiresAt: 1_800_000_000_000 }] });
      expect(await client.status()).toEqual({ allowMutation: true, instrumentation: true, patches: [{ ...PATCH, leaseExpiresAt: 1_800_000_000_000 }] });
    });

    it("never sends jvm.classes.patches: the register is only what jvm.status reports", async () => {
      const { call, client } = clientReturning({ allowMutation: true, instrumentation: true, patches: [PATCH] });
      await client.status();
      expect(calledOperations(call)).toEqual(["jvm.status"]);
    });

    it("leaves a status without a register as it was reported, whatever the instrumentation says", async () => {
      await expect(clientReturning({ allowMutation: true }).client.status()).resolves.toEqual({ allowMutation: true });
      await expect(clientReturning({ allowMutation: true, instrumentation: true }).client.status()).resolves.toEqual({ allowMutation: true, instrumentation: true });
      await expect(clientReturning({ allowMutation: true, instrumentation: false, patches: null }).client.status()).resolves.toEqual({ allowMutation: true, instrumentation: false });
    });

    // Rows are validated by patchesFromStatus (status.test.ts), so a bad one can fail the register
    // without failing the status every mutation gate also reads.
    it.each([
      ["patches that is not an array", { patches: {} }],
      ["a row that is not an object", { patches: [1] }],
      ["a row without a class", { patches: [{ loader: "app", patched: true }] }],
      ["a lease that is not a number", { patches: [{ ...PATCH, leaseExpiresAt: "soon" }] }],
    ])("still reads the status when it carries %s", async (_name, extra) => {
      const { client } = clientReturning({ allowMutation: true, instrumentation: true, ...extra });
      await expect(client.status()).resolves.toMatchObject({ allowMutation: true, instrumentation: true });
    });
  });

  it("omits unset optional params and flags code, patch, restore and logging calls as mutations", async () => {
    const { call, client } = clientReturning({ success: true, diagnostics: [], classes: [], total: 0, offset: 0, limit: 50 });
    await client.classes({ query: "Order", loader: undefined, limit: 50 });
    await client.compileClass({ class: "com.example.A", source: "class A {}" });
    await client.patchClass({ class: "com.example.A", loader: "6d06d69c", source: "class A {}", leaseSeconds: 120 });
    await client.restoreClass({ class: "com.example.A", loader: "6d06d69c" });
    await client.setLoggerLevel({ name: "com.example", level: null });
    await client.evaluateOgnl({ expression: "@java.lang.System@getProperties()" });
    expect(call.mock.calls.map(([operation, params, options]) => [operation, params, options.allowMutation])).toEqual([
      ["jvm.classes", { query: "Order", limit: 50 }, false],
      ["jvm.classes.compile", { class: "com.example.A", source: "class A {}" }, false],
      ["jvm.classes.patch", { class: "com.example.A", loader: "6d06d69c", source: "class A {}", leaseSeconds: 120 }, true],
      ["jvm.classes.restore", { class: "com.example.A", loader: "6d06d69c" }, true],
      ["jvm.logging.set", { name: "com.example", level: null }, true],
      ["jvm.ognl.eval", { expression: "@java.lang.System@getProperties()" }, true],
    ]);
  });

  it("returns the thread dump text and the base64 bytecode", async () => {
    expect(await clientReturning("Full thread dump").client.threadDump()).toBe("Full thread dump");
    expect(await clientReturning({ bytecode: "yv66vg==" }).client.classBytecode({ class: "com.example.A" })).toBe("yv66vg==");
  });

  it("defaults optional metric and source collections", async () => {
    const metrics = await clientReturning({ capturedAt: "t", runtime: {}, memory: { heap: [], nonHeap: [], buffer: [] }, processCpuPercent: null }).client.metrics();
    expect([metrics.garbageCollectors, metrics.connectors, metrics.dataSources]).toEqual([[], [], []]);
    const source = await clientReturning({ class: "A", loader: "l", source: "", methods: [], decompiler: "CFR", digest: "d" }).client.classSource({ class: "A" });
    expect(source.sourceLineNumbers).toEqual([]);
  });

  describe("garbage collector readings", () => {
    const metricsWith = (garbageCollectors: unknown) =>
      clientReturning({ capturedAt: "t", runtime: {}, memory: { heap: [], nonHeap: [], buffer: [] }, processCpuPercent: null, garbageCollectors }).client.metrics();

    it("turns the JVM's -1 (count or time undefined for the collector) into null and keeps every real reading", async () => {
      const { garbageCollectors } = await metricsWith([
        { name: "Both", collectionCount: -1, collectionTime: -1 },
        { name: "TimeOnly", collectionCount: 4, collectionTime: -1 },
        { name: "CountOnly", collectionCount: -1, collectionTime: 90 },
        { name: "Zero", collectionCount: 0, collectionTime: 0 },
        { name: "Known", collectionCount: 12, collectionTime: 340 },
      ]);
      expect(garbageCollectors).toEqual([
        { name: "Both", collectionCount: null, collectionTime: null },
        { name: "TimeOnly", collectionCount: 4, collectionTime: null },
        { name: "CountOnly", collectionCount: null, collectionTime: 90 },
        { name: "Zero", collectionCount: 0, collectionTime: 0 },
        { name: "Known", collectionCount: 12, collectionTime: 340 },
      ]);
    });

    it("passes an explicit null through", async () => {
      const { garbageCollectors } = await metricsWith([{ name: "G1", collectionCount: null, collectionTime: 5 }]);
      expect(garbageCollectors).toEqual([{ name: "G1", collectionCount: null, collectionTime: 5 }]);
    });

    it("treats a field the agent did not send as unknown, so one collector cannot fail the whole metrics read", async () => {
      const { garbageCollectors } = await metricsWith([{ name: "A", collectionCount: 3 }, { name: "B", collectionTime: 9 }, { name: "C" }]);
      expect(garbageCollectors).toEqual([
        { name: "A", collectionCount: 3, collectionTime: null },
        { name: "B", collectionCount: null, collectionTime: 9 },
        { name: "C", collectionCount: null, collectionTime: null },
      ]);
    });

    it.each([
      ["a string count", [{ name: "G1", collectionCount: "3", collectionTime: 1 }], 'jvm.metrics: expected garbageCollectors[0].collectionCount to be a non-negative number, -1 or null, received "3"'],
      ["a negative time other than -1", [{ name: "G1", collectionCount: 3, collectionTime: -2 }], "jvm.metrics: expected garbageCollectors[0].collectionTime to be a non-negative number, -1 or null, received -2"],
      ["a negative count other than -1", [{ name: "G0" }, { name: "G1", collectionCount: -5, collectionTime: 1 }], "garbageCollectors[1].collectionCount"],
      ["a non-finite time", [{ name: "G1", collectionCount: 3, collectionTime: "NaN" }], "garbageCollectors[0].collectionTime"],
      ["a non-object row", [7], "jvm.metrics: garbageCollectors[0]: expected an object, received 7"],
    ])("rejects %s", async (_case, rows, message) => {
      await expect(metricsWith(rows)).rejects.toThrow(message);
    });
  });

  it.each([
    ["status", () => clientReturning({}).client.status(), "jvm.status: expected allowMutation to be a boolean"],
    ["threads", () => clientReturning({ sampledMs: 200 }).client.threads({ sampleMs: 200 }), "jvm.threads: expected threads to be an array"],
    ["dump", () => clientReturning({ text: "x" }).client.threadDump(), "jvm.threads.dump: expected a string"],
    ["compile", () => clientReturning({ diagnostics: [] }).client.compileClass({ class: "A", source: "" }), "jvm.classes.compile: expected success to be a boolean"],
    ["loaders", () => clientReturning({}).client.classLoaders(), "jvm.loaders: expected result to be an array"],
    ["search", () => clientReturning([1]).client.searchMBeans(""), "jvm.jmx.search: expected ObjectName strings"],
    ["info", () => clientReturning({ attributes: [] }).client.mbeanInfo("a:b=c"), "jvm.jmx.info: expected operations to be an array"],
    ["read", () => clientReturning(null).client.readMBeanAttributes("a:b=c"), "jvm.jmx.read: expected an object, received null"],
  ])("rejects a malformed %s response", async (_name, run, message) => {
    await expect(run()).rejects.toThrow(message);
  });
});
