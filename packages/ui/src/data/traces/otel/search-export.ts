import { getRemoteFormatMeta } from "../../clicky-download";
import { useClickyExport } from "../../clicky-export/useClickyExport";
import type { SearchResult, SearchValues } from "./api";
import { fetchExport, saveExport } from "./export-file";

/** What the server downloads a search as (tracequery's searchExportFormats). */
const FORMATS = ["csv", "excel", "json", "markdown", "html"] as const;
export type SearchExportFormat = (typeof FORMATS)[number];
/** Where the traces values finds are downloaded in a format. */
export type SearchExportUrl = (format: SearchExportFormat, values: SearchValues) => string;

export function useSearchExport({ value, result, url }: { value: SearchValues; result: SearchResult | undefined; url: SearchExportUrl | undefined }) {
  const listed = result?.traces.length ?? 0;
  return useClickyExport({
    title: "Export traces",
    formats: url && listed > 0 ? FORMATS.map(format => {
      const { label, description, icon, iconClassName } = getRemoteFormatMeta(format);
      return { format, label, description, icon, iconClassName };
    }) : [],
    scopes: [
      { scope: "loaded", label: `Loaded traces (${listed.toLocaleString()})` },
      { scope: "all", label: "All matching traces" },
    ],
    onDownload: async ({ format, scope }) => {
      const { limit: _limit, offset: _offset, ...filters } = value;
      const endpoint = url!(format as SearchExportFormat, filters);
      const init = scope === "loaded"
        ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(result!.traces) }
        : undefined;
      const response = await fetchExport(`${endpoint}${endpoint.includes("?") ? "&" : "?"}scope=${scope}`, init);
      await saveExport(response, `traces.${format}`);
    },
  });
}
