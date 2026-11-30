import { describe, expect, it } from "vitest";
import { readStepDetail, type StepDetail, type StepFile } from "./stepKind";

const STEP = { id: "report", kind: "facet" };
const HTML_REPORT: StepFile = { path: "/work/out/report.html", name: "report.html", mime: "text/html", title: "Quarterly report" };
const PDF_REPORT: StepFile = { path: "/work/out/report.pdf", name: "report.pdf", mime: "application/pdf", title: "Quarterly report (PDF)" };

function stepOf(detail: unknown): StepDetail {
  const result = readStepDetail(detail);
  if (result.kind !== "step") throw new Error(`expected a step detail, got ${JSON.stringify(result)}`);
  return result.step;
}

describe("a step's attached files", () => {
  it("reads each {path, name, mime, title} entry in order and keeps them out of the raw rest", () => {
    const step = stepOf({ step: STEP, files: [HTML_REPORT, PDF_REPORT], cel_trace: "cel: true" });
    expect(step.files).toEqual([HTML_REPORT, PDF_REPORT]);
    expect(step.rest).toEqual({ cel_trace: "cel: true" });
  });

  it("leaves files unset for a step that attached none, and for a null value", () => {
    expect(stepOf({ step: STEP }).files).toBeUndefined();
    expect(stepOf({ step: STEP, files: null }).files).toBeUndefined();
  });

  it("allows a file without a title", () => {
    const { title: _title, ...untitled } = HTML_REPORT;
    expect(stepOf({ step: STEP, files: [untitled] }).files).toEqual([untitled]);
  });

  it.each([
    ["a non-array", { files: {} }, "detail.files must be an array"],
    ["a non-object entry", { files: ["report.html"] }, "detail.files[0] must be an object"],
    ["a missing path", { files: [HTML_REPORT, { ...PDF_REPORT, path: undefined }] }, "detail.files[1].path must be a string"],
    ["a missing name", { files: [{ ...HTML_REPORT, name: undefined }] }, "detail.files[0].name must be a string"],
    ["a missing mime", { files: [{ ...HTML_REPORT, mime: undefined }] }, "detail.files[0].mime must be a string"],
    ["a non-string title", { files: [{ ...HTML_REPORT, title: 4 }] }, "detail.files[0].title must be a string"],
  ])("reports %s as invalid, naming the field", (_name, extra, error) => {
    expect(readStepDetail({ step: STEP, ...extra })).toEqual({ kind: "invalid", error });
  });
});
