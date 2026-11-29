/**
 * The data types a profile field may declare.
 *
 * Kept apart from profileFieldList.tsx so that module exports only components
 * (react/only-export-components).
 */

export const PROFILE_FIELD_TYPES = [
  "string",
  "number",
  "boolean",
  "datetime",
  "age",
  "duration",
  "bytes",
  "status",
  "health",
  "key_value",
  "key_values",
  "json",
] as const;
