import type { Meta, StoryObj } from "@storybook/react-vite";
import { StepFilesView } from "./StepFilesView";
import type { StepFile } from "./stepKind";

const REPORT_HTML = "<!doctype html><h1 style='font-family:sans-serif'>Quarterly report</h1><p style='font-family:sans-serif'>Rendered by a facet step.</p>";
const CHART_SVG = "<svg xmlns='http://www.w3.org/2000/svg' width='320' height='120'><rect width='320' height='120' fill='#e2e8f0'/><rect x='20' y='50' width='40' height='60' fill='#0ea5e9'/><rect x='80' y='30' width='40' height='80' fill='#0ea5e9'/><rect x='140' y='10' width='40' height='100' fill='#0ea5e9'/></svg>";

// The story host serves the bytes as data: URIs; a real host maps `path` to its file endpoint.
const BODIES: Record<string, string> = {
  "/out/report.html": `data:text/html;charset=utf-8,${encodeURIComponent(REPORT_HTML)}`,
  "/out/chart.svg": `data:image/svg+xml;charset=utf-8,${encodeURIComponent(CHART_SVG)}`,
  "/out/rows.csv": `data:text/csv;charset=utf-8,${encodeURIComponent("id,total\n1,10\n2,20\n")}`,
};

const fileUrl = (path: string) => BODIES[path] ?? (() => { throw new Error(`story has no body for ${path}`); })();

const HTML: StepFile = { path: "/out/report.html", name: "report.html", mime: "text/html", title: "Quarterly report" };
const IMAGE: StepFile = { path: "/out/chart.svg", name: "chart.svg", mime: "image/svg+xml", title: "Revenue chart" };
const CSV: StepFile = { path: "/out/rows.csv", name: "rows.csv", mime: "text/csv" };

const meta: Meta<typeof StepFilesView> = {
  title: "Data/Verification/StepFilesView",
  component: StepFilesView,
  parameters: {
    docs: {
      description: {
        component:
          "Previews the files a fixture step attached: text/html in an iframe sandboxed to scripts only (with an open link), application/pdf in an object element, image/* as an img, and a download link for every file. Props-only; the host maps a file's path to a URL through `fileUrl`.",
      },
    },
  },
  args: { fileUrl },
};

export default meta;
type Story = StoryObj<typeof StepFilesView>;

export const HtmlReport: Story = { args: { files: [HTML] } };
export const ImageAndDownload: Story = { args: { files: [IMAGE, CSV] } };
export const Mixed: Story = { args: { files: [HTML, IMAGE, CSV] } };
