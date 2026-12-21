import { useRef, useState } from "react";
import { Combobox } from "./Combobox";
import { SegmentedControl } from "./SegmentedControl";
import {
  unionBranches, matchesUnionBranch, branchLabels, branchType, seedUnionBranch, carryOverToBranch,
  stringListBranch, stringListTags, stringListValue,
} from "./json-schema-form-union-model";
import type { FieldControl, RenderContext } from "./json-schema-form-types";

const MAX_SEGMENTED_BRANCHES = 6;

export function UnionControl({ field, fieldId, ctx }: { field: FieldControl; fieldId: string; ctx: RenderContext }) {
  const list = stringListBranch(unionBranches(field.schema));
  return list
    ? <StringListControl field={field} list={list} ctx={ctx} />
    : <BranchControl field={field} fieldId={fieldId} ctx={ctx} />;
}

// A `string | string[]` union is one tag field: a single value reads as one
// tag, and the value keeps the string form until a second tag is added.
function StringListControl({ field, list, ctx }: { field: FieldControl; list: FieldControl["schema"]; ctx: RenderContext }) {
  const { oneOf: _oneOf, anyOf: _anyOf, ...base } = field.schema;
  const prop = { ...base, ...list, title: field.label };
  const nodes = ctx.render.renderFieldNodes({ key: field.key, prop, required: field.required,
    value: stringListTags(field.value), onChange: (tags) => field.onChange(stringListValue(tags)), instancePath: ctx.instancePath }, ctx);
  return <>{nodes?.value}</>;
}

function BranchControl({ field, fieldId, ctx }: { field: FieldControl; fieldId: string; ctx: RenderContext }) {
  const drafts = useRef(new Map<number, unknown>());
  const [preferred, setPreferred] = useState<number | null>(null);
  const branches = unionBranches(field.schema);
  const preferredBranch = preferred === null ? undefined : branches[preferred];
  const matched = preferredBranch && (matchesUnionBranch(preferredBranch, field.value) || (branchType(preferredBranch) === "string" && typeof field.value === "string")) ? preferred! : branches.findIndex((branch) => matchesUnionBranch(branch, field.value));
  const selected = matched < 0 ? 0 : matched;
  const branch = branches[selected];
  if (!branch) throw new Error(`Union ${field.key} has no branch`);
  const { oneOf: _oneOf, anyOf: _anyOf, ...base } = field.schema;
  const prop = { ...base, ...branch, title: field.label, ...(field.nullable ? { anyOf: [branch, { type: "null" as const }] } : {}) };
  const nodes = ctx.render.renderFieldNodes({ key: field.key, prop, required: field.required,
    value: field.value, onChange: field.onChange, instancePath: ctx.instancePath }, ctx);
  const inferFromValue = branches.every((item) =>
    ["string", "number", "integer", "boolean"].includes(branchType(item)) && Object.keys(item).every((key) => key === "type"),
  );
  const disabled = ctx.readOnly || field.readOnly;
  const options = branchLabels(branches).map((label, i) => ({ value: String(i), label, branch: branches[i]! }));
  const selectBranch = (value: string) => {
    const next = Number(value);
    const target = branches[next];
    if (!target) throw new Error(`Unknown union variant ${next}`);
    if (matched >= 0) drafts.current.set(selected, field.value);
    setPreferred(next);
    if (drafts.current.has(next)) return field.onChange(drafts.current.get(next));
    // A literal branch (an object const or enum) is its value; only a branch of
    // properties carries the shared fields over.
    const literal = target.const !== undefined || target.enum !== undefined;
    field.onChange(branchType(target) === "object" && !literal ? carryOverToBranch(target, field.value) : seedUnionBranch(target));
  };
  // Like the endpoint access-mode picker: a segmented choice above the branch
  // fields, falling back to a searchable combobox once the choice set is too
  // large to scan; it shows each branch's `x-icon` and description and filters on both.
  const picker = options.length <= MAX_SEGMENTED_BRANCHES
    ? <SegmentedControl value={String(selected)} wrap aria-label={`${field.label} format`} onChange={selectBranch}
      options={options.map((option) => ({ id: option.value, label: option.label, ...(disabled ? { disabled } : {}) }))} />
    : <Combobox id={`${fieldId}-variant`} ariaLabel={`${field.label} format`} value={String(selected)} required allowCustomValue={false}
      {...(disabled ? { disabled } : {})} size={ctx.size}
      options={options.map(({ value, label, branch: item }) => ({
        value, label,
        ...(item["x-icon"] ? { icon: item["x-icon"] } : {}),
        ...(item.description ? { description: item.description } : {}),
      }))}
      onChange={(value) => value && selectBranch(value)} />;
  return <div className="flex min-w-0 flex-col gap-density-2" data-jsf-union>
    {!inferFromValue && <div className="min-w-0">{picker}</div>}
    {branchType(branch) === "null" ? <code>null</code> : nodes?.value}
  </div>;
}
