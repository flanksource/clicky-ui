import { cn } from "../lib/utils";
import { Combobox } from "./Combobox";
import { JSONPathField } from "./JSONPathField";
import type { SecretKind } from "./SecretKeySelector";
import type { useSecretOptions } from "./use-secret-options";

export const SHRINKABLE_FIELD = "max-w-full min-w-0 shrink";
const RESOURCE_FIELD = `${SHRINKABLE_FIELD} w-full basis-auto grow-0 @min-[22rem]/secret:basis-40`;
const KEY_FIELD = `${SHRINKABLE_FIELD} w-full basis-auto grow @min-[22rem]/secret:basis-72`;

/** The name and key of a Secret, ConfigMap or Helm release, side by side. */
export function SecretReferenceFields({
  refKind,
  selectedName,
  selectedKey,
  options,
  setName,
  setKey,
  ariaLabels,
}: {
  refKind: SecretKind;
  selectedName: string;
  selectedKey: string;
  options: ReturnType<typeof useSecretOptions>;
  setName: (value: string) => void;
  setKey: (value: string) => void;
  /** Accessible names, for a form where the pair is one field among others. */
  ariaLabels?: { name: string; key: string };
}) {
  const {
    nameOptions,
    keyOptions,
    resourcesLoading,
    previewLoading,
    nameInvalid,
    keyInvalid,
    helmValues,
    helmValuesError,
  } = options;
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 @min-[22rem]/secret:flex-row",
        SHRINKABLE_FIELD,
        "grow",
      )}
      data-slot="secret-reference-fields"
    >
      <div className={RESOURCE_FIELD} data-slot="secret-resource-field">
        <Combobox
          options={nameOptions}
          value={selectedName}
          onChange={setName}
          allowCustomValue
          loading={resourcesLoading}
          invalid={nameInvalid}
          placeholder={`Select ${refKind}…`}
          {...(ariaLabels ? { ariaLabel: ariaLabels.name } : {})}
        />
      </div>
      <div className={KEY_FIELD} data-slot="secret-key-field">
        {refKind === "helm" ? (
          <JSONPathField
            aria-label="Helm value JSONPath"
            value={selectedKey}
            onChange={setKey}
            disabled={!selectedName}
            invalid={keyInvalid || !!helmValuesError}
            title={helmValuesError}
            placeholder={selectedName ? keyPlaceholder(refKind) : "—"}
            {...(helmValues === undefined ? {} : { json: helmValues })}
          />
        ) : (
          <Combobox
            options={keyOptions}
            value={selectedKey}
            onChange={setKey}
            allowCustomValue
            loading={previewLoading}
            invalid={keyInvalid}
            placeholder={selectedName ? keyPlaceholder(refKind) : "—"}
            {...(ariaLabels ? { ariaLabel: ariaLabels.key } : {})}
          />
        )}
      </div>
    </div>
  );
}

// keyPlaceholder hints the key field: helm keys are jsonpath expressions into
// the merged release values, the others are literal data keys.
function keyPlaceholder(kind: SecretKind): string {
  return kind === "helm" ? "jsonpath…" : "Key…";
}
