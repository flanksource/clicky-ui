// Previews of the files a step attached (StepContext.AttachFile): a facet
// step's html/pdf/png reports, or anything else a kind produced. The host owns
// where the bytes live, so it passes `fileUrl(path)`; the view only decides how
// each mime type is shown. HTML is untrusted output, so it runs in an iframe
// sandboxed to scripts alone — no same-origin, forms, popups or top navigation.

import { UiDownload, UiExternalLink } from "../../icons";
import type { StepFile } from "./stepKind";

export type StepFilesViewProps = {
  files: StepFile[];
  /** The URL the host serves an attached file's `path` at, e.g. `/api/step-files?path=…`. */
  fileUrl: (path: string) => string;
};

// A report is the step's main evidence, so its preview fills the detail pane's
// height (TestDetailPanel's size container, 100cqh) less the tab padding and the
// file's caption row; outside a size container cqh falls back to the viewport.
const PREVIEW_HEIGHT = "h-[calc(100cqh-4.5rem)] min-h-96";
const LINK = "inline-flex items-center gap-1 text-xs text-primary hover:underline";

type Preview = "html" | "pdf" | "image" | "none";

function previewKind(mime: string): Preview {
  const type = mime.split(";", 1)[0]!.trim().toLowerCase();
  if (type === "text/html") return "html";
  if (type === "application/pdf") return "pdf";
  if (type.startsWith("image/")) return "image";
  return "none";
}

/** PDFs get their own detail tab; every other attached file previews in the step's detail. */
export function isPdfFile(file: StepFile): boolean {
  return previewKind(file.mime) === "pdf";
}

function FilePreview({ file, url, preview }: { file: StepFile; url: string; preview: Preview }) {
  const label = file.title ?? file.name;
  switch (preview) {
    case "html":
      return <iframe src={url} title={label} sandbox="allow-scripts" className={`${PREVIEW_HEIGHT} w-full rounded border border-border bg-white`} />;
    case "pdf":
      return (
        <object data={url} type="application/pdf" aria-label={label} className={`${PREVIEW_HEIGHT} w-full rounded border border-border`}>
          <span className="text-xs text-muted-foreground">This browser cannot preview PDFs; use the download link.</span>
        </object>
      );
    case "image":
      return <img src={url} alt={label} className="max-h-96 max-w-full rounded border border-border object-contain" />;
    case "none":
      return null;
  }
}

/** Every attached file, previewed by mime type, each with a download link (and an open link for HTML). */
export function StepFilesView({ files, fileUrl }: StepFilesViewProps) {
  if (files.length === 0) return null;
  return (
    <div className="min-w-0 space-y-3" data-step-files="">
      {files.map((file) => {
        const url = fileUrl(file.path);
        const preview = previewKind(file.mime);
        return (
          <figure key={file.path} className="min-w-0 space-y-1.5" data-step-file={file.name}>
            <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-sm font-medium" data-file-title="">{file.title ?? file.name}</span>
              <span className="text-[11px] text-muted-foreground">{file.name} · {file.mime}</span>
              {preview === "html" && (
                <a className={LINK} href={url} target="_blank" rel="noopener noreferrer" data-file-open="">
                  <UiExternalLink aria-hidden /> Open
                </a>
              )}
              <a className={LINK} href={url} download={file.name} data-file-download="">
                <UiDownload aria-hidden /> Download
              </a>
            </figcaption>
            <FilePreview file={file} url={url} preview={preview} />
          </figure>
        );
      })}
    </div>
  );
}
