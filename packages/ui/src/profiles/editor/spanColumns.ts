import type { ProfileColumn } from "../wizard/profileWizardModel";
import { profileSchema } from "../profileApi";

export function defaultSpanColumns(): ProfileColumn[] {
  const columns = profileSchema().properties?.spans?.["x-clicky-default-columns"];
  if (!Array.isArray(columns) || !columns.length) throw new Error("Profile schema is missing canonical span defaults");
  return structuredClone(columns) as ProfileColumn[];
}

// The normalized span's attribute maps. A path into one is a normalized source
// whether or not any sampled span carries that key, so it is never checked
// against the sample.
const SPAN_ATTRIBUTE_SOURCES = new Set(["_span_attributes", "_resource"]);

export function obsoleteSpanColumns(configured: ProfileColumn[], available: ProfileColumn[]): string[] {
  return configured.filter((column) => {
    if (column.source && SPAN_ATTRIBUTE_SOURCES.has(column.source) && column.jsonpath) return false;
    return !available.some((field) => field.name === (column.source || column.name) || (column.source !== undefined && field.source === column.source && field.jsonpath === column.jsonpath));
  }).map((column) => column.name);
}
