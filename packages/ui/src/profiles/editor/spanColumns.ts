import type { ProfileColumn } from "../wizard/profileWizardModel";
import { profileSchema } from "../profileApi";

export function defaultSpanColumns(): ProfileColumn[] {
  const columns = profileSchema().properties?.spans?.["x-clicky-default-columns"];
  if (!Array.isArray(columns) || !columns.length) throw new Error("Profile schema is missing canonical span defaults");
  return structuredClone(columns) as ProfileColumn[];
}
