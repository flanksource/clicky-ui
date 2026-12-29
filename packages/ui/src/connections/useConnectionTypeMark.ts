import { useState } from "react";
import type { FieldOption } from "../components/json-schema-form-types";
import { connectionTypeLabel } from "./connectionTypes";

/**
 * The label and icon of a typed picker's one type: the schema's, else what the
 * options say, as for a plugin's type, else the type's own name. What the options
 * said is kept while a search matches none, so the control does not change its
 * name.
 */
export function useConnectionTypeMark({
  type,
  options,
  typeIcons,
  typeLabels,
}: {
  type: string | undefined;
  options: FieldOption[];
  typeIcons?: Record<string, string> | undefined;
  typeLabels?: Record<string, string> | undefined;
}): { label: string; icon: string } | undefined {
  const [listed, setListed] = useState<{ type: string | undefined; group?: string | undefined; icon?: string | undefined }>({ type });
  const first = options[0];
  const said = first
    ? { type, group: first.group, icon: typeof first.icon === "string" ? first.icon : undefined }
    : listed.type === type
      ? listed
      : { type };
  if (said.type !== listed.type || said.group !== listed.group || said.icon !== listed.icon) setListed(said);
  if (!type) return undefined;
  return { label: typeLabels?.[type] ?? said.group ?? connectionTypeLabel(type), icon: typeIcons?.[type] ?? said.icon ?? type };
}
