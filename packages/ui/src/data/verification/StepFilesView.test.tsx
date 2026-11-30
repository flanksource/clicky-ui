import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { StepFilesView } from "./StepFilesView";
import { StepKindSections } from "./stepKindViews";
import { readStepDetail, type StepFile } from "./stepKind";

const fileUrl = (path: string) => `/api/step-files?path=${encodeURIComponent(path)}`;
const file = (name: string, mime: string, title?: string): StepFile => ({
  path: `/work/out/${name}`, name, mime, ...(title === undefined ? {} : { title }),
});

const HTML = file("report.html", "text/html", "Quarterly report");
const PDF = file("report.pdf", "application/pdf");
const PNG = file("chart.png", "image/png", "Revenue chart");
const CSV = file("rows.csv", "text/csv");

afterEach(cleanup);

const entry = (name: string) => document.querySelector<HTMLElement>(`[data-step-file="${name}"]`)!;

describe("StepFilesView", () => {
  it("previews text/html in an iframe sandboxed to scripts only, with an open link", () => {
    render(<StepFilesView files={[HTML]} fileUrl={fileUrl} />);
    const frame = entry("report.html").querySelector("iframe")!;
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame.getAttribute("src")).toBe(fileUrl(HTML.path));
    const open = entry("report.html").querySelector<HTMLAnchorElement>("a[data-file-open]")!;
    expect(open.getAttribute("href")).toBe(fileUrl(HTML.path));
    expect(open.getAttribute("target")).toBe("_blank");
  });

  it("previews application/pdf in an object element", () => {
    render(<StepFilesView files={[PDF]} fileUrl={fileUrl} />);
    const object = entry("report.pdf").querySelector("object")!;
    expect(object.getAttribute("data")).toBe(fileUrl(PDF.path));
    expect(object.getAttribute("type")).toBe("application/pdf");
  });

  it("previews image/* as an img whose alt is the file's title", () => {
    render(<StepFilesView files={[PNG]} fileUrl={fileUrl} />);
    const img = entry("chart.png").querySelector("img")!;
    expect(img.getAttribute("src")).toBe(fileUrl(PNG.path));
    expect(img.getAttribute("alt")).toBe("Revenue chart");
  });

  it("offers a download link for every file, and no preview for an unknown type", () => {
    render(<StepFilesView files={[HTML, PDF, PNG, CSV]} fileUrl={fileUrl} />);
    for (const f of [HTML, PDF, PNG, CSV]) {
      const download = entry(f.name).querySelector<HTMLAnchorElement>("a[data-file-download]")!;
      expect(download.getAttribute("href")).toBe(fileUrl(f.path));
      expect(download.getAttribute("download")).toBe(f.name);
    }
    expect(entry("rows.csv").querySelector("iframe, object, img")).toBeNull();
  });

  it("labels each file with its title, falling back to its name", () => {
    render(<StepFilesView files={[HTML, PDF]} fileUrl={fileUrl} />);
    expect(entry("report.html").querySelector("[data-file-title]")!.textContent).toBe("Quarterly report");
    expect(entry("report.pdf").querySelector("[data-file-title]")!.textContent).toBe("report.pdf");
  });

  it("shows the files section in a step's detail, and fails loudly when the host passed no fileUrl", () => {
    const step = (() => {
      const result = readStepDetail({ step: { id: "report", kind: "facet" }, files: [HTML] });
      if (result.kind !== "step") throw new Error("expected a step");
      return result.step;
    })();
    render(<StepKindSections step={step} fileUrl={fileUrl} />);
    expect(document.querySelector("[data-step-section='files'] iframe")!.getAttribute("src")).toBe(fileUrl(HTML.path));
    cleanup();
    render(<StepKindSections step={step} />);
    expect(document.querySelector("[role='alert']")!.textContent).toContain("no fileUrl");
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("renders nothing when the step attached no files", () => {
    const { container } = render(<StepFilesView files={[]} fileUrl={fileUrl} />);
    expect(container.innerHTML).toBe("");
  });
});
