import { useCallback, useMemo, useState } from "react";
import { EndpointSelector } from "./EndpointSelector";
import { SecretFieldLabelContext } from "./form-layout-context";
import {
  parseEndpointValue,
  serializeEndpointValue,
  type EndpointExtraMode,
  type EndpointSelectorValue,
} from "./EndpointSelector.model";
import {
  parseSecretRef,
  serializeSecretRef,
} from "./SecretKeySelector.model";
import {
  SecretKeySelector,
  type SecretKeyValue,
} from "./SecretKeySelector";
import { NEW_OIDC_REFERENCE } from "./OidcReference.model";
import type { FieldControl } from "./json-schema-form-types";
import type { SecretFormExtensionOptions } from "./secret-form-extension";

export type SecretFormFieldProps = SecretFormExtensionOptions & {
  field: FieldControl;
  namespace: string;
  allowWorkload: boolean;
  /** An extra endpoint mode beside URL and the workload modes (`allowWorkload` only). */
  endpointExtraMode?: EndpointExtraMode;
};

function defaultSecretValue(source: unknown): SecretKeyValue | undefined {
  switch (source) {
    case "value":
      return { kind: "value", value: "" };
    case "onepassword":
      return { kind: "onepassword", ref: "" };
    case "serviceaccount":
      return { kind: "serviceaccount", name: "" };
    case "oidc":
      return { kind: "oidc", ref: NEW_OIDC_REFERENCE };
    case "secret":
    case "configmap":
    case "helm":
      return { kind: source, name: "", key: "" };
    default:
      return undefined;
  }
}

function useFieldDraft<T>({
  raw,
  parsed,
  seeded,
  serialize,
  onChange,
}: {
  raw: unknown;
  parsed: T | undefined;
  seeded: T | undefined;
  serialize: (next: T | undefined) => string;
  onChange: (next: unknown) => void;
}): [T | undefined, (next: T | undefined) => void] {
  const rawString = typeof raw === "string" ? raw : "";
  // Boxed so a committed clear stays cleared instead of falling back to the seed.
  const [draft, setDraft] = useState<{ value: T | undefined; serialized: string }>();
  const [observed, setObserved] = useState(rawString);
  if (rawString !== observed) {
    setObserved(rawString);
    if (draft && rawString !== draft.serialized) setDraft(undefined);
  }

  const commit = useCallback(
    (next: T | undefined) => {
      const serialized = serialize(next);
      setDraft({ value: next, serialized });
      onChange(serialized);
    },
    [onChange, serialize],
  );

  return [draft ? draft.value : (parsed ?? seeded), commit];
}

export function SecretFormField({
  field,
  namespace,
  allowWorkload,
  endpointExtraMode,
  loaders,
  secretSources,
  urlSources,
}: SecretFormFieldProps) {
  const loadResources = useCallback(
    (kind: Parameters<typeof loaders.loadResources>[0]) =>
      loaders.loadResources(kind, namespace),
    [loaders, namespace],
  );
  const loadKeyPreview = useCallback(
    (kind: Parameters<typeof loaders.loadKeyPreview>[0], name: string) =>
      loaders.loadKeyPreview(kind, name, namespace),
    [loaders, namespace],
  );
  const loadHelmValues = useMemo(
    () =>
      loaders.loadHelmValues
        ? (name: string) => loaders.loadHelmValues!(name, namespace)
        : undefined,
    [loaders, namespace],
  );
  const loadServiceAccounts = useCallback(
    () => loaders.loadServiceAccounts(namespace),
    [loaders, namespace],
  );
  const loadWorkloads = useCallback(
    (kinds: Parameters<typeof loaders.loadWorkloads>[1]) =>
      loaders.loadWorkloads(namespace, kinds),
    [loaders, namespace],
  );
  const onePassword = useMemo(
    () => ({
      loadVaults: loaders.loadOnePasswordVaults,
      loadItems: loaders.loadOnePasswordItems,
      loadFields: loaders.loadOnePasswordFields,
    }),
    [loaders],
  );

  const defaultSource = field.schema["x-clicky-default-source"];
  const [secretValue, changeSecret] = useFieldDraft<SecretKeyValue>({
    raw: field.value,
    parsed: parseSecretRef(field.value),
    seeded: defaultSecretValue(defaultSource),
    serialize: serializeSecretRef,
    onChange: field.onChange,
  });
  const endpointSeed = defaultSecretValue(defaultSource);
  const [endpointValue, changeEndpoint] = useFieldDraft<EndpointSelectorValue>({
    raw: field.value,
    parsed: parseEndpointValue(field.value),
    seeded: endpointSeed ? { mode: "url", source: endpointSeed } : undefined,
    serialize: serializeEndpointValue,
    onChange: field.onChange,
  });

  if (allowWorkload) {
    return (
      <EndpointSelector
        value={endpointValue}
        onChange={changeEndpoint}
        namespace={namespace}
        modes={[
          "url",
          "service",
          "cluster-ip",
          "api-proxy",
          "ingress",
          "port-forward",
        ]}
        loadWorkloads={loadWorkloads}
        urlSelector={{
          loadResources,
          loadKeyPreview,
          ...(loadHelmValues ? { loadHelmValues } : {}),
          loadServiceAccounts,
          onePassword,
          ...(urlSources ? { sources: urlSources } : {}),
        }}
        showPath
        showIngressPort
        allowCustomPort
        {...(endpointExtraMode ? { extraMode: endpointExtraMode } : {})}
      />
    );
  }

  return (
    <SecretFieldLabelContext.Provider value={field.label}>
      <SecretKeySelector
        value={secretValue}
        maskLiteral={field.schema.format === "password"}
        onChange={changeSecret}
        loadResources={loadResources}
        loadKeyPreview={loadKeyPreview}
        {...(loadHelmValues ? { loadHelmValues } : {})}
        loadServiceAccounts={loadServiceAccounts}
        onePassword={onePassword}
        {...(secretSources ? { sources: secretSources } : {})}
      />
    </SecretFieldLabelContext.Provider>
  );
}
