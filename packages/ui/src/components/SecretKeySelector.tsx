import { createElement, useContext, useMemo } from "react";
import { useSecretOptions } from "./use-secret-options";
import { SecretFieldLabelContext } from "./form-layout-context";
import {
  K8SSecret,
  K8SConfigmap,
  Helm,
  K8SServiceaccount,
  Vault,
} from "../data/flanksource-icons";
import { type StaticIconComponent } from "../data/Icon";
import { cn } from "../lib/utils";
import { UiEdit } from "../icons";
import { Combobox, type ComboboxOption } from "./Combobox";
import { IconMenuPicker, type IconMenuOption } from "./icon-menu-picker";
import { JSONPathField } from "./JSONPathField";
import { OnePasswordSelector } from "./OnePasswordSelector";
import type { OnePasswordLoaders } from "./OnePasswordSelector.model";

// SecretKeySelector picks how a credential is sourced and lowers the choice into
// a single reference string the consumer persists. It supports Kubernetes
// Secrets and ConfigMaps (name + key), Helm release values (name + jsonpath
// key), a service-account token (name only), a 1Password reference
// (op://vault/item/field), and a static inline "Value". It is presentational:
// it fetches nothing — the consumer supplies async `loadResources` /
// `loadKeyPreview` (for keyed kinds) and optional `loadServiceAccounts` getters.

/** Kinds that reference a named resource plus one of its keys. */
export type SecretKind = "secret" | "configmap" | "helm";

/** Every source the picker can emit, including the non-keyed ones. */
export type SecretValueSource =
  | SecretKind
  | "serviceaccount"
  | "onepassword"
  | "value";

/** One key's mid-masked preview. `value` is already masked by the consumer. */
export type KeyPreview = { key: string; value: string };

/**
 * The selector's value: a {kind,name,key} reference into a Secret / ConfigMap /
 * Helm release, a service-account token by name, a 1Password op:// reference, or
 * a static inline literal.
 */
export type SecretKeyValue =
  | { kind: SecretKind; name: string; key: string }
  | { kind: "serviceaccount"; name: string }
  | { kind: "onepassword"; ref: string }
  | { kind: "value"; value: string };

/** A named secret/configmap/helm-release and its data key names (values never returned). */
export type SecretResource = { name: string; keys?: string[] };

export type SecretKeySelectorProps = {
  value: SecretKeyValue | undefined;
  onChange: (next: SecretKeyValue | undefined) => void;
  /** Optional catalog of names and keys; without it, references accept custom entry. */
  loadResources?: (kind: SecretKind) => Promise<SecretResource[]>;
  /** Loads mid-masked previews for the named keyed resource's keys. */
  loadKeyPreview?: (kind: SecretKind, name: string) => Promise<KeyPreview[]>;
  /**
   * Loads the named Helm release's merged values, with scalars already masked by
   * the consumer, so the helm key's JSONPath picker can browse where a value
   * lives. Without it the helm key is a plain JSONPath text field.
   */
  loadHelmValues?: (name: string) => Promise<unknown>;
  /**
   * Loads the service-account names (no keys) for the "serviceaccount" source.
   * When omitted, that source's name field accepts freeform entry only.
   */
  loadServiceAccounts?: () => Promise<SecretResource[]>;
  /** Optional metadata for cascading vault, item, and field pickers; otherwise accepts an op:// reference. */
  onePassword?: OnePasswordLoaders;
  /**
   * The sources offered in the picker, in order. Defaults to
   * `["secret", "configmap", "value"]` (or drops "value" when `allowLiteral` is
   * false). Pass an explicit list to offer helm / serviceaccount / onepassword.
   */
  sources?: SecretValueSource[];
  /**
   * Shorthand honoured only when `sources` is not supplied: `false` drops the
   * inline "Value" source, leaving Secret/ConfigMap. Ignored when `sources` is
   * given.
   */
  allowLiteral?: boolean | undefined;
  maskLiteral?: boolean;
  /**
   * When true, a chosen name absent from the loaded resources, or a key absent
   * from the chosen keyed resource's keys, is flagged invalid (once the load
   * settles). The onepassword and literal sources are never strict-flagged.
   */
  strict?: boolean | undefined;
  className?: string;
};

const DEFAULT_SOURCES: SecretValueSource[] = ["secret", "configmap", "value"];

const SHRINKABLE_FIELD = "max-w-full min-w-0 shrink";
const SOURCE_FIELD = `${SHRINKABLE_FIELD} basis-40 grow-0`;
const RESOURCE_FIELD = `${SHRINKABLE_FIELD} w-full basis-auto grow-0 @min-[22rem]/secret:basis-40`;
const KEY_FIELD = `${SHRINKABLE_FIELD} w-full basis-auto grow @min-[22rem]/secret:basis-72`;
const VALUE_FIELD = `${SHRINKABLE_FIELD} basis-64 grow`;

export function SecretKeySelector({
  value,
  onChange,
  loadResources,
  loadKeyPreview,
  loadHelmValues,
  loadServiceAccounts,
  onePassword,
  sources,
  allowLiteral = true,
  maskLiteral = false,
  strict = false,
  className,
}: SecretKeySelectorProps) {
  const literalLabel = useContext(SecretFieldLabelContext);
  const selectedSource = value?.kind;
  const sourceList = useMemo<SecretValueSource[]>(() => {
    const choices: SecretValueSource[] =
      sources ?? (allowLiteral ? DEFAULT_SOURCES : ["secret", "configmap"]);
    return selectedSource && !choices.includes(selectedSource)
      ? [selectedSource, ...choices]
      : choices;
  }, [sources, allowLiteral, selectedSource]);

  const source: SecretValueSource = value?.kind ?? sourceList[0] ?? "secret";
  const isKeyed =
    source === "secret" || source === "configmap" || source === "helm";
  const isServiceAccount = source === "serviceaccount";

  // A keyed source's refKind drives the loaders; other sources default to "secret".
  const refKind: SecretKind = isKeyed ? (source as SecretKind) : "secret";

  const selectedName =
    value && (value.kind === "serviceaccount" || isRefKind(value))
      ? value.name
      : "";
  const selectedKey = value && isRefKind(value) ? value.key : "";
  const literalValue = value && value.kind === "value" ? value.value : "";
  const opRef = value && value.kind === "onepassword" ? value.ref : "";

  const options = useSecretOptions({
    source,
    refKind,
    isKeyed,
    isServiceAccount,
    selectedName,
    selectedKey,
    strict,
    loadResources,
    loadServiceAccounts,
    loadKeyPreview,
    loadHelmValues,
  });

  const setSource = (next: SecretValueSource) => {
    switch (next) {
      case "value":
        return onChange({ kind: "value", value: "" });
      case "onepassword":
        return onChange({ kind: "onepassword", ref: "" });
      case "serviceaccount":
        return onChange({ kind: "serviceaccount", name: "" });
      default:
        return onChange({ kind: next, name: "", key: "" });
    }
  };
  const setName = (name: string) => {
    if (isServiceAccount)
      return onChange(name ? { kind: "serviceaccount", name } : undefined);
    return onChange(
      name ? { kind: refKind, name, key: selectedKey } : undefined,
    );
  };
  const setKey = (key: string) =>
    selectedName
      ? onChange({ kind: refKind, name: selectedName, key })
      : undefined;
  const setLiteral = (v: string) => onChange({ kind: "value", value: v });
  const setOpRef = (ref: string) => onChange({ kind: "onepassword", ref });

  const sourceOptions = useMemo<ComboboxOption[]>(
    () =>
      sourceList.map((k) => ({
        value: k,
        label: SOURCE_LABEL[k],
        icon: createElement(SOURCE_ICON[k], { className: "size-4" }),
      })),
    [sourceList],
  );
  const sourceMenuOptions = useMemo<IconMenuOption<SecretValueSource>[]>(
    () =>
      sourceList.map((kind) => ({
        value: kind,
        label: SOURCE_LABEL[kind],
        icon: SOURCE_ICON[kind],
      })),
    [sourceList],
  );

  return (
    <div
      data-slot="secret-key-selector"
      className={cn("@container/secret w-full min-w-0", className)}
    >
      <div
        className="flex w-full max-w-full min-w-0 flex-nowrap items-center gap-2"
        data-slot="secret-fields"
      >
        <div
          className={cn(SOURCE_FIELD, "@max-md:hidden")}
          data-slot="secret-source-combobox"
        >
          <Combobox
            ariaLabel="Secret value source"
            options={sourceOptions}
            value={source}
            onChange={(next) => setSource(next as SecretValueSource)}
            allowCustomValue={false}
            required
          />
        </div>
        <div
          className="hidden shrink-0 @max-md:!block"
          data-slot="secret-source-menu"
        >
          <IconMenuPicker
            value={source}
            onChange={setSource}
            options={sourceMenuOptions}
            ariaLabel="Secret value source"
            triggerClassName="size-control-h rounded-md border border-input bg-background"
          />
        </div>
        <SecretSourceFields
          source={source}
          refKind={refKind}
          selectedName={selectedName}
          selectedKey={selectedKey}
          literalValue={literalValue}
          maskLiteral={maskLiteral}
          literalLabel={literalLabel}
          opRef={opRef}
          onePassword={onePassword}
          options={options}
          setLiteral={setLiteral}
          setOpRef={setOpRef}
          setName={setName}
          setKey={setKey}
        />
      </div>
    </div>
  );
}

function SecretSourceFields({
  source,
  refKind,
  selectedName,
  selectedKey,
  literalValue,
  maskLiteral,
  literalLabel,
  opRef,
  onePassword,
  options,
  setLiteral,
  setOpRef,
  setName,
  setKey,
}: {
  source: SecretValueSource;
  refKind: SecretKind;
  selectedName: string;
  selectedKey: string;
  literalValue: string;
  maskLiteral: boolean;
  literalLabel: string;
  opRef: string;
  onePassword: SecretKeySelectorProps["onePassword"];
  options: ReturnType<typeof useSecretOptions>;
  setLiteral: (value: string) => void;
  setOpRef: (value: string) => void;
  setName: (value: string) => void;
  setKey: (value: string) => void;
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
  switch (source) {
    case "value":
      return (
        <TextField
          value={literalValue}
          masked={maskLiteral}
          onChange={setLiteral}
          placeholder="Static value…"
          ariaLabel={literalLabel}
        />
      );
    case "onepassword":
      return onePassword ? (
        <div className={VALUE_FIELD} data-slot="secret-onepassword-field">
          <OnePasswordSelector
            value={opRef}
            onChange={setOpRef}
            {...onePassword}
            allowCustomValue
          />
        </div>
      ) : (
        <TextField
          value={opRef}
          onChange={setOpRef}
          placeholder="op://vault/item/field"
          ariaLabel="1Password reference"
        />
      );
    case "serviceaccount":
      return (
        <div className={VALUE_FIELD} data-slot="secret-serviceaccount-field">
          <Combobox
            options={nameOptions}
            value={selectedName}
            onChange={setName}
            allowCustomValue
            loading={resourcesLoading}
            invalid={nameInvalid}
            placeholder="Service account…"
          />
        </div>
      );
    default:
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
              />
            )}
          </div>
        </div>
      );
  }
}

function TextField({
  masked = false,
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  masked?: boolean;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  ariaLabel: string;
}) {
  return (
    <div className={VALUE_FIELD} data-slot="secret-value-fields">
      <input
        type={masked ? "password" : "text"}
        autoComplete={masked ? "new-password" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn(
          "h-control-h w-full min-w-0 rounded border border-input bg-background px-control-px text-sm",
          "outline-none focus-visible:ring-2 focus-visible:ring-ring",
        )}
      />
    </div>
  );
}

// isRefKind narrows to the keyed variants that carry both a name and a key.
function isRefKind(
  v: SecretKeyValue,
): v is { kind: SecretKind; name: string; key: string } {
  return v.kind === "secret" || v.kind === "configmap" || v.kind === "helm";
}

// keyPlaceholder hints the key field: helm keys are jsonpath expressions into
// the merged release values, the others are literal data keys.
function keyPlaceholder(kind: SecretKind): string {
  return kind === "helm" ? "jsonpath…" : "Key…";
}

// Each source's leading glyph. The flanksource FCs carry static metadata that
// doesn't unify with ComponentType, so type the slot as a plain render function.
const SOURCE_ICON: Record<SecretValueSource, StaticIconComponent> = {
  secret: K8SSecret,
  configmap: K8SConfigmap,
  helm: Helm,
  serviceaccount: K8SServiceaccount,
  onepassword: Vault,
  value: UiEdit,
};

const SOURCE_LABEL: Record<SecretValueSource, string> = {
  secret: "Secret",
  configmap: "ConfigMap",
  helm: "Helm",
  serviceaccount: "Service Account",
  onepassword: "1Password",
  value: "Value",
};
