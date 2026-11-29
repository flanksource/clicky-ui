import { useMemo, useState } from "react";
import { Badge } from "../../data/Badge";
import { Button } from "../../components/button";
import { Icon } from "../../data/Icon";
import { Modal } from "../../overlay/Modal";
import type {
  FieldControl,
  PostExtensionContext,
} from "../../components/json-schema-form-types";
import { initialInput, rowSamples } from "../../expressions/playground/hostEvaluation";
import { LazyEmbeddedPlayground } from "../../expressions/playground/LazyEmbeddedPlayground";
import { UiCheck, UiCode2 } from "../../icons";
import { useJsonPathSample } from "../query/jsonPathSample";
import {
  celPlaygroundEvaluator,
  celPlaygroundExamples,
  celPlaygroundExpectation,
  celPlaygroundFormatPath,
  celScopeBindings,
} from "./celPlayground";
import { profileCelEnvironment, type CelEnvironment, type CelScope } from "./celExpression";

function scopeOf(schema: Record<string, unknown>): CelScope {
  const declared = schema["x-clicky-cel-scope"];
  return declared === "batch" || declared === "boundary" ? declared : "row";
}

type CelEditorProps = {
  value: string;
  /** A profile scope, or the host's own environment for CEL that is not a profile's. */
  scope: CelScope | CelEnvironment;
  rows: Record<string, unknown>[];
  title: string;
  onChange: (next: string) => void;
  onClose: () => void;
};

/**
 * The expression editor: the full expression playground, run on the engine that
 * runs the column.
 *
 * Its subject is still coverage, not syntax. An expression is written against
 * the rows on screen and the rows it reads nothing from are the ones the author
 * has not looked at — and because this engine folds a missing field into null
 * instead of throwing, a wrong expression comes back clean. So every sampled row
 * is a playground sample: "All samples" runs the expression against each and
 * walks the ones that produce nothing. The playground's own editors, object
 * graph and function catalogue are what the input already had.
 */
export function CelEditorDialog({ value, scope, rows, title, onChange, onClose }: CelEditorProps) {
  const environment = useMemo(
    () => (typeof scope === "string" ? profileCelEnvironment(scope) : scope),
    [scope],
  );
  const [draft, setDraft] = useState(value);
  const samples = useMemo(() => rowSamples(rows, environment.rowLabel), [rows, environment]);
  const input = initialInput(samples);
  const evaluate = useMemo(() => celPlaygroundEvaluator(environment), [environment]);
  const formatPath = useMemo(() => celPlaygroundFormatPath(environment), [environment]);
  const expectation = useMemo(() => celPlaygroundExpectation(environment), [environment]);
  const examples = useMemo(
    () => celPlaygroundExamples(environment, rows, input),
    [environment, rows, input],
  );

  return (
    <Modal
      open
      onClose={onClose}
      title={`Expression — ${title}`}
      size="full"
      scrollBody={false}
      className="h-[85vh]"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="gap-1.5"
            onClick={() => {
              onChange(draft);
              onClose();
            }}
          >
            <Icon icon={UiCheck} className="text-[12px]" />
            Apply
          </Button>
        </div>
      }
    >
      <div className="flex h-full min-h-0 flex-col gap-2">
        <ScopeLine environment={environment} rows={rows} />
        <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border">
          <LazyEmbeddedPlayground
            language="cel"
            source={value}
            input={input}
            onSourceChange={setDraft}
            evaluate={evaluate}
            samples={samples}
            examples={examples}
            expectation={expectation}
            formatPath={formatPath}
          />
        </div>
      </div>
    </Modal>
  );
}

/** "3 users", "1 user" — the header's count, in the environment's own noun. */
function countOf(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * What the playground cannot know: which scope this is, how many rows back it,
 * and the variables other than the row that the expression may name.
 */
function ScopeLine({ environment, rows }: { environment: CelEnvironment; rows: Record<string, unknown>[] }) {
  const noun = environment.rowNoun ?? "sampled row";
  const bindings = celScopeBindings(environment, rows[0]);
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <Badge tone="info" variant="soft" size="md">
        {environment.label}
      </Badge>
      <span className="text-muted-foreground">
        {rows.length > 0
          ? countOf(rows.length, noun)
          : environment.rowNoun
            ? `no ${noun}s — the input starts as {}`
            : "nothing sampled yet — the input starts as {}"}
      </span>
      {bindings.map((binding) => (
        <span key={binding.name} className="flex items-baseline gap-1" title={binding.detail}>
          <code className="font-mono text-[11px] text-primary">{binding.name}</code>
          <span className="text-muted-foreground">{binding.detail}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * The button that opens the editor for an expression already on screen.
 *
 * Separate from the input it sits beside, because the two surfaces that own a
 * CEL string disagree about the input: a schema-rendered field is one line, and
 * the column editor gives it a textarea. What they agree on is that testing it
 * is a click away from wherever it is typed.
 */
export function CelTestButton({
  value,
  scope,
  rows,
  title,
  disabled,
  onChange,
}: {
  value: string;
  scope: CelScope | CelEnvironment;
  rows: unknown[];
  title: string;
  disabled?: boolean;
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const records = useMemo(() => rows.filter(isRecord), [rows]);
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className="shrink-0 gap-1"
        onClick={() => setOpen(true)}
        {...(disabled === undefined ? {} : { disabled })}
      >
        <Icon icon={UiCode2} className="text-[12px]" />
        Test
      </Button>
      {open && (
        <CelEditorDialog
          value={value}
          scope={scope}
          rows={records}
          title={title}
          onChange={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** The schema-rendered field: the current expression, with the editor a click away. */
export function CelField({ field, ctx }: { field: FieldControl; ctx?: PostExtensionContext }) {
  const rows = useJsonPathSample(ctx?.rootValue);
  const value = (field.value as string) ?? "";

  return (
    <div className="flex items-center gap-1.5">
      <input
        className="w-full rounded border border-border bg-card px-2 py-1 font-mono text-xs"
        value={value}
        onChange={(event) => field.onChange(event.target.value)}
        aria-label="CEL expression"
        {...(field.readOnly === undefined ? {} : { disabled: field.readOnly })}
      />
      <CelTestButton
        value={value}
        scope={scopeOf(field.schema)}
        rows={rows}
        title={String(field.schema.title ?? "CEL")}
        disabled={field.readOnly === true}
        onChange={(next) => field.onChange(next)}
      />
    </div>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
