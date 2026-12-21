import { useEffect, useMemo, useState } from "react";
import type { ComboboxOption } from "./Combobox";
import type {
  KeyPreview,
  SecretKeySelectorProps,
  SecretKind,
  SecretResource,
  SecretValueSource,
} from "./SecretKeySelector";

export function useSecretOptions({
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
}: {
  loadResources: SecretKeySelectorProps["loadResources"];
  loadServiceAccounts: SecretKeySelectorProps["loadServiceAccounts"];
  loadKeyPreview: SecretKeySelectorProps["loadKeyPreview"];
  loadHelmValues: SecretKeySelectorProps["loadHelmValues"];
  source: SecretValueSource;
  refKind: SecretKind;
  isKeyed: boolean;
  isServiceAccount: boolean;
  selectedName: string;
  selectedKey: string;
  strict: boolean;
}) {
  const [resources, setResources] = useState<SecretResource[]>([]);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [previews, setPreviews] = useState<KeyPreview[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Load the name list for keyed kinds (secret/configmap/helm) and, when a
  // loader is supplied, for the serviceaccount source. Other sources list nothing.
  useEffect(() => {
    const loader =
      isKeyed && loadResources
        ? () => loadResources(refKind)
        : isServiceAccount && loadServiceAccounts
          ? loadServiceAccounts
          : null;
    if (!loader) {
      setResources([]);
      return;
    }
    let cancelled = false;
    setResourcesLoading(true);
    loader()
      .then((res) => !cancelled && setResources(res))
      .finally(() => !cancelled && setResourcesLoading(false));
    return () => {
      cancelled = true;
    };
  }, [loadResources, loadServiceAccounts, refKind, isKeyed, isServiceAccount]);

  useEffect(() => {
    if (!isKeyed || !selectedName || !loadKeyPreview) {
      setPreviews([]);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    loadKeyPreview(refKind, selectedName)
      .then((res) => !cancelled && setPreviews(res))
      .catch(() => !cancelled && setPreviews([]))
      .finally(() => !cancelled && setPreviewLoading(false));
    return () => {
      cancelled = true;
    };
  }, [loadKeyPreview, refKind, selectedName, isKeyed]);

  const [helmValues, setHelmValues] = useState<unknown>();
  const [helmValuesError, setHelmValuesError] = useState<string>();
  useEffect(() => {
    setHelmValues(undefined);
    setHelmValuesError(undefined);
    if (source !== "helm" || !selectedName || !loadHelmValues) return;
    let cancelled = false;
    loadHelmValues(selectedName)
      .then((res) => !cancelled && setHelmValues(res))
      .catch(
        (err: unknown) =>
          !cancelled &&
          setHelmValuesError(err instanceof Error ? err.message : String(err)),
      );
    return () => {
      cancelled = true;
    };
  }, [loadHelmValues, source, selectedName]);

  const nameOptions = useMemo<ComboboxOption[]>(
    () => resources.map((r) => ({ value: r.name, label: r.name })),
    [resources],
  );
  const selectedResource = useMemo(
    () => resources.find((r) => r.name === selectedName),
    [resources, selectedName],
  );
  const keyOptions = useMemo(
    () => buildKeyOptions(selectedResource?.keys ?? [], previews, selectedKey),
    [selectedResource, selectedKey, previews],
  );

  // Strict validity: the name is invalid when it names no loaded resource; the
  // key is invalid when, with a resolved resource, it isn't one of that
  // resource's keys. Only names from a listed source are checked (a
  // serviceaccount source with no loader lists nothing, so it never flags).
  const listsNames =
    (isKeyed && !!loadResources) || (isServiceAccount && !!loadServiceAccounts);
  const nameInvalid =
    strict &&
    listsNames &&
    !!selectedName &&
    !resourcesLoading &&
    !selectedResource;
  const keyInvalid =
    strict &&
    isKeyed &&
    !!selectedKey &&
    !!selectedResource &&
    !resourcesLoading &&
    !(selectedResource.keys ?? []).includes(selectedKey);
  return {
    nameOptions,
    keyOptions,
    resourcesLoading,
    previewLoading,
    nameInvalid,
    keyInvalid,
    helmValues,
    helmValuesError,
  };
}

// buildKeyOptions labels each key with its mid-masked preview value when one is
// available. A selected key absent from the list is pinned so the selection
// stays visible.
function buildKeyOptions(
  keys: string[],
  previews: KeyPreview[],
  selectedKey: string,
): ComboboxOption[] {
  const masked = new Map(previews.map((p) => [p.key, p.value]));
  const base = keys.map((k) => ({
    value: k,
    label: masked.has(k) ? `${k} — ${masked.get(k)}` : k,
  }));
  if (selectedKey && !base.some((o) => o.value === selectedKey)) {
    return [{ value: selectedKey, label: selectedKey }, ...base];
  }
  return base;
}
