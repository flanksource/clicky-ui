import { useId } from "react";
import { Combobox } from "./Combobox";
import { Field } from "./Field";
import { InputField } from "./InputField";
import { SecretReferenceFields } from "./SecretReferenceFields";
import { useSecretOptions } from "./use-secret-options";
import type { SecretKeySelectorProps } from "./SecretKeySelector";
import {
  OIDC_IDENTITIES,
  OIDC_TARGETS,
  formatOidcReference,
  joinClientSecret,
  parseOidcReference,
  splitClientSecret,
  validateOidcReference,
  oidcVisibleParameters,
  withOidcIdentity,
  withOidcTarget,
  type OidcIdentity,
  type OidcParameter,
  type OidcReference,
  type OidcTarget,
} from "./OidcReference.model";

type Loaders = Pick<
  SecretKeySelectorProps,
  "loadResources" | "loadKeyPreview" | "loadServiceAccounts" | "strict"
>;

export type OidcReferenceFieldsProps = Loaders & {
  /** An `oidc://` reference. Text that cannot be read is shown as it is. */
  value: string;
  onChange: (next: string) => void;
};

const IDENTITY_LABEL: Record<OidcIdentity, string> = {
  serviceaccount: "Service account",
  "eks-pod-identity": "EKS Pod Identity",
  "ec2-instance": "EC2 instance role",
  spiffe: "SPIFFE",
  gcp: "Google Cloud",
  azure: "Azure",
};

const TARGET_LABEL: Record<OidcTarget, string> = {
  exchange: "Token exchange (RFC 8693)",
  gcp: "Google access token",
  azure: "Microsoft Entra access token",
};

type FieldText = { label: string; placeholder?: string; helper?: string };

const FIELD_TEXT: Record<OidcParameter, FieldText> = {
  identity_audience: {
    label: "Identity audience",
    helper: "Who takes the identity token",
  },
  name: {
    label: "Service account",
    helper: "In the namespace of the reference",
  },
  token_file: { label: "Token file", helper: "A projected token of this pod" },
  region: { label: "AWS region", placeholder: "AWS_REGION" },
  socket: {
    label: "Workload API socket",
    placeholder: "SPIFFE_ENDPOINT_SOCKET",
  },
  id: { label: "SPIFFE ID", placeholder: "The default one" },
  identity_client_id: {
    label: "Identity client ID",
    placeholder: "AZURE_CLIENT_ID",
  },
  issuer: { label: "Issuer URL" },
  token_url: { label: "Token URL" },
  audience: { label: "Access token audience" },
  scope: { label: "Scopes", placeholder: "Separated by spaces" },
  client_id: { label: "Client ID" },
  client_secret: {
    label: "Client secret",
    helper: "A key of a Secret, never the secret itself",
  },
  provider: {
    label: "Workload identity provider",
    placeholder:
      "projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>",
  },
  service_account: { label: "Service account to act as", placeholder: "Email" },
  tenant_id: { label: "Tenant ID" },
  authority: { label: "Authority", helper: "Of a sovereign cloud" },
};

const AZURE_TEXT: Partial<Record<OidcParameter, FieldText>> = {
  client_id: { label: "Application client ID" },
  scope: { label: "Scope", placeholder: "https://vault.azure.net/.default" },
};

const EC2_TEXT: Partial<Record<OidcParameter, FieldText>> = {
  region: {
    label: "AWS region",
    helper: "Defaults to AWS_REGION, then the instance's region",
  },
};

/** What a field says, where the target or identity gives it another meaning. */
function fieldText(name: OidcParameter, { identity, target }: OidcReference) {
  return (
    (target === "azure" ? AZURE_TEXT[name] : undefined) ??
    (identity === "ec2-instance" ? EC2_TEXT[name] : undefined) ??
    FIELD_TEXT[name]
  );
}

/** Fields whose values are too long, or too many, for one column. */
const WIDE_FIELDS: ReadonlySet<OidcParameter> = new Set([
  "provider",
  "client_secret",
]);

/** Marks what has to be filled in; either/or pairs are left to their errors. */
function isRequired(
  name: OidcParameter,
  { identity, target, params }: OidcReference,
) {
  switch (name) {
    case "identity_audience":
      return (
        (target === "exchange" && !params.token_file) ||
        (target === "gcp" && identity === "azure")
      );
    case "provider":
      return identity !== "gcp";
    case "tenant_id":
      return identity !== "azure";
    case "client_id":
      return target === "azure" ? identity !== "azure" : !!params.client_secret;
    case "scope":
      return target === "azure";
    default:
      return false;
  }
}

/** The fields of an oidc source: who the workload is, and which token it gets. */
export function OidcReferenceFields({
  value,
  onChange,
  ...loaders
}: OidcReferenceFieldsProps) {
  const id = useId();
  const parsed = parseOidcReference(value);
  if (!parsed.reference) {
    return (
      <Field
        label="OIDC reference"
        htmlFor={id}
        error={`Cannot read this reference: ${parsed.error}`}
      >
        <InputField id={id} value={value} onChange={onChange} invalid />
      </Field>
    );
  }
  return (
    <OidcForm {...loaders} reference={parsed.reference} onChange={onChange} />
  );
}

function OidcForm({
  reference,
  onChange,
  ...loaders
}: Loaders & { reference: OidcReference; onChange: (next: string) => void }) {
  const id = useId();
  const errors = validateOidcReference(reference);
  const write = (next: OidcReference) => onChange(formatOidcReference(next));
  const setParameter = (name: OidcParameter, next: string) =>
    write({ ...reference, params: { ...reference.params, [name]: next } });
  return (
    <div className="grid w-full min-w-0 grid-cols-1 items-start gap-2 @min-[34rem]/secret:grid-cols-2">
      <Field label="Identity" htmlFor={`${id}-identity`}>
        <Combobox
          id={`${id}-identity`}
          ariaLabel="Identity"
          options={OIDC_IDENTITIES.map((k) => ({
            value: k,
            label: IDENTITY_LABEL[k],
          }))}
          value={reference.identity}
          onChange={(next) =>
            write(withOidcIdentity(reference, next as OidcIdentity))
          }
          allowCustomValue={false}
          required
        />
      </Field>
      <Field label="Access token" htmlFor={`${id}-target`}>
        <Combobox
          id={`${id}-target`}
          ariaLabel="Access token"
          options={OIDC_TARGETS.map((k) => ({
            value: k,
            label: TARGET_LABEL[k],
          }))}
          value={reference.target}
          onChange={(next) =>
            write(withOidcTarget(reference, next as OidcTarget))
          }
          allowCustomValue={false}
          required
        />
      </Field>
      {oidcVisibleParameters(reference).map((name) => (
        <OidcParameterField
          key={name}
          id={`${id}-${name}`}
          name={name}
          reference={reference}
          error={errors[name]}
          onChange={(next) => setParameter(name, next)}
          {...loaders}
        />
      ))}
    </div>
  );
}

function OidcParameterField({
  id,
  name,
  reference,
  error,
  onChange,
  ...loaders
}: Loaders & {
  id: string;
  name: OidcParameter;
  reference: OidcReference;
  error: string | undefined;
  onChange: (next: string) => void;
}) {
  const text = fieldText(name, reference);
  const value = reference.params[name] ?? "";
  return (
    <Field
      label={text.label}
      htmlFor={id}
      required={isRequired(name, reference)}
      error={error}
      helper={text.helper}
      {...(WIDE_FIELDS.has(name)
        ? { className: "@min-[34rem]/secret:col-span-2" }
        : {})}
    >
      {name === "name" ? (
        <ServiceAccountName
          id={id}
          label={text.label}
          value={value}
          invalid={!!error}
          onChange={onChange}
          {...loaders}
        />
      ) : name === "client_secret" ? (
        <ClientSecret value={value} onChange={onChange} {...loaders} />
      ) : (
        <InputField
          id={id}
          value={value}
          onChange={onChange}
          invalid={!!error}
          {...(text.placeholder ? { placeholder: text.placeholder } : {})}
        />
      )}
    </Field>
  );
}

/** The options a Secret or service account field lists, from the host's loaders. */
function useReferenceOptions(
  source: "secret" | "serviceaccount",
  selectedName: string,
  selectedKey: string,
  {
    loadResources,
    loadKeyPreview,
    loadServiceAccounts,
    strict = false,
  }: Loaders,
) {
  return useSecretOptions({
    source,
    refKind: "secret",
    isKeyed: source === "secret",
    isServiceAccount: source === "serviceaccount",
    selectedName,
    selectedKey,
    strict,
    loadResources,
    loadKeyPreview,
    loadServiceAccounts,
    loadHelmValues: undefined,
  });
}

function ServiceAccountName({
  id,
  label,
  value,
  invalid,
  onChange,
  ...loaders
}: Loaders & {
  id: string;
  label: string;
  value: string;
  invalid: boolean;
  onChange: (next: string) => void;
}) {
  const options = useReferenceOptions("serviceaccount", value, "", loaders);
  return (
    <Combobox
      id={id}
      ariaLabel={label}
      options={options.nameOptions}
      value={value}
      onChange={onChange}
      allowCustomValue
      loading={options.resourcesLoading}
      invalid={invalid || options.nameInvalid}
      placeholder="Service account…"
    />
  );
}

function ClientSecret({
  value,
  onChange,
  ...loaders
}: Loaders & { value: string; onChange: (next: string) => void }) {
  const { name, key } = splitClientSecret(value);
  const options = useReferenceOptions("secret", name, key, loaders);
  return (
    <SecretReferenceFields
      refKind="secret"
      selectedName={name}
      selectedKey={key}
      options={options}
      setName={(next) => onChange(joinClientSecret(next, key))}
      setKey={(next) => onChange(joinClientSecret(name, next))}
      ariaLabels={{ name: "Client secret name", key: "Client secret key" }}
    />
  );
}
