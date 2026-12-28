// The string form of commons-db's OIDCSource, which exchanges the identity a
// workload already has for an access token:
// oidc://<identity>?target=<target>&<parameter>=<value>...
// flanksource/commons-db types/envvar_oidc.go is the authority for this grammar
// and for what validateOidcReference rejects.

export const OIDC_SCHEME = "oidc://";

export const OIDC_IDENTITIES = [
  "serviceaccount",
  "eks-pod-identity",
  "ec2-instance",
  "spiffe",
  "gcp",
  "azure",
] as const;
export type OidcIdentity = (typeof OIDC_IDENTITIES)[number];

export const OIDC_TARGETS = ["exchange", "gcp", "azure"] as const;
export type OidcTarget = (typeof OIDC_TARGETS)[number];

const IDENTITY_PARAMETERS = {
  serviceaccount: ["name", "token_file"],
  "eks-pod-identity": ["region"],
  "ec2-instance": ["region"],
  spiffe: ["token_file", "socket", "id"],
  gcp: [],
  azure: ["identity_client_id"],
} as const satisfies Record<OidcIdentity, readonly string[]>;

const TARGET_PARAMETERS = {
  exchange: [
    "issuer",
    "token_url",
    "audience",
    "scope",
    "client_id",
    "client_secret",
  ],
  gcp: ["provider", "service_account", "scope"],
  azure: ["tenant_id", "client_id", "scope", "authority"],
} as const satisfies Record<OidcTarget, readonly string[]>;

export type OidcParameter =
  | "identity_audience"
  | (typeof IDENTITY_PARAMETERS)[OidcIdentity][number]
  | (typeof TARGET_PARAMETERS)[OidcTarget][number];

/** A reference that can be read; it may still be missing something. */
export type OidcReference = {
  identity: OidcIdentity;
  target: OidcTarget;
  /** Only the parameters that have a value. */
  params: Partial<Record<OidcParameter, string>>;
};

export type OidcParseResult =
  | { reference: OidcReference; error?: never }
  | { reference?: never; error: string };

export type OidcErrors = Partial<Record<OidcParameter, string>>;

/** What a newly chosen oidc source starts from. */
export const NEW_OIDC_REFERENCE = `${OIDC_SCHEME}serviceaccount?target=exchange`;

const SECRET_SCHEME = "secret://";

function decodeComponent(text: string): string | undefined {
  try {
    return decodeURIComponent(text.replace(/\+/g, " "));
  } catch (error) {
    if (error instanceof URIError) return undefined;
    throw error;
  }
}

/** Reads a query as Go's url.ParseQuery does, which is stricter than URLSearchParams. */
function parseQuery(query: string): Map<string, string[]> | undefined {
  const out = new Map<string, string[]>();
  for (const pair of query.split("&")) {
    if (pair === "") continue;
    if (pair.includes(";")) return undefined;
    const equals = pair.indexOf("=");
    const name = decodeComponent(equals < 0 ? pair : pair.slice(0, equals));
    const value = decodeComponent(equals < 0 ? "" : pair.slice(equals + 1));
    if (name === undefined || value === undefined) return undefined;
    out.set(name, [...(out.get(name) ?? []), value]);
  }
  return out;
}

function parametersOf(
  identity: OidcIdentity,
  target: OidcTarget,
): OidcParameter[] {
  return [
    ...IDENTITY_PARAMETERS[identity],
    "identity_audience",
    ...TARGET_PARAMETERS[target],
  ];
}

function isOneOf<T extends string>(
  value: string | undefined,
  choices: readonly T[],
): value is T {
  return choices.includes(value as T);
}

/** The errors never repeat values: somebody can put a secret where a reference should be. */
export function parseOidcReference(ref: string): OidcParseResult {
  if (!ref.startsWith(OIDC_SCHEME)) {
    return { error: "want oidc://<identity>?target=<target>" };
  }
  const rest = ref.slice(OIDC_SCHEME.length);
  const mark = rest.indexOf("?");
  const identity = mark < 0 ? rest : rest.slice(0, mark);
  const query = parseQuery(mark < 0 ? "" : rest.slice(mark + 1));
  if (!query) return { error: "its parameters are not a URL query" };
  if (!isOneOf(identity, OIDC_IDENTITIES)) {
    return {
      error:
        "want an identity of serviceaccount, eks-pod-identity, ec2-instance, spiffe, gcp or azure",
    };
  }
  const target = query.get("target")?.[0];
  if (!isOneOf(target, OIDC_TARGETS)) {
    return { error: "want a target of exchange, gcp or azure" };
  }
  return parseParameters({ identity, target, params: {} }, query);
}

function parseParameters(
  reference: OidcReference,
  query: Map<string, string[]>,
): OidcParseResult {
  const known = parametersOf(reference.identity, reference.target);
  for (const [name, values] of query) {
    if (name !== "target" && !isOneOf(name, known)) {
      return {
        error: `unknown parameter "${name}" for this identity and target`,
      };
    }
    if (values.length !== 1) {
      return { error: `parameter "${name}" is there ${values.length} times` };
    }
    if (name !== "target" && values[0])
      reference.params[name as OidcParameter] = values[0];
  }
  const secret = reference.params.client_secret;
  if (secret && !secret.startsWith(SECRET_SCHEME)) {
    return {
      error:
        "client_secret has to be secret://name/key, and not a secret itself",
    };
  }
  return { reference };
}

/** Go's url.QueryEscape, so that a string is written as the backend writes it. */
function escapeComponent(text: string): string {
  return encodeURIComponent(text)
    .replace(
      /[!'()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    )
    .replace(/%20/g, "+");
}

export function formatOidcReference({
  identity,
  target,
  params,
}: OidcReference): string {
  const query = Object.entries({ ...params, target })
    .filter(([, value]) => value !== "")
    .sort(([left], [right]) => (left < right ? -1 : 1))
    .map(([name, value]) => `${name}=${escapeComponent(value)}`)
    .join("&");
  return `${OIDC_SCHEME}${identity}?${query}`;
}

export function splitClientSecret(value: string | undefined): {
  name: string;
  key: string;
} {
  const path = value?.slice(SECRET_SCHEME.length) ?? "";
  const slash = path.indexOf("/");
  return slash < 0
    ? { name: path, key: "" }
    : { name: path.slice(0, slash), key: path.slice(slash + 1) };
}

/** A key without a Secret is nothing: the parameter goes away with the name. */
export function joinClientSecret(name: string, key: string): string {
  return name ? `${SECRET_SCHEME}${name}/${key}` : "";
}

/** Whether the cloud this runs on gives the access token itself, with nothing to exchange. */
export function isPlatformToken({
  identity,
  target,
  params,
}: OidcReference): boolean {
  return (
    (identity === "gcp" && target === "gcp" && !params.provider) ||
    (identity === "azure" && target === "azure" && !params.tenant_id)
  );
}

/** The parameters this identity and target take, in the order a form asks for them. */
export function oidcVisibleParameters(
  reference: OidcReference,
): OidcParameter[] {
  const { identity, target, params } = reference;
  const fixedAudience = !!params.token_file || isPlatformToken(reference);
  return parametersOf(identity, target).filter(
    (name) =>
      name !== "identity_audience" ||
      !fixedAudience ||
      !!params.identity_audience,
  );
}

function validateIdentity(reference: OidcReference, errors: OidcErrors) {
  const { identity, params } = reference;
  if (identity === "serviceaccount" && !params.name === !params.token_file) {
    errors.name = errors.token_file = params.name
      ? "Set a service account name or a token file, not both."
      : "Set either a service account name or a token file.";
  }
  if (
    identity === "spiffe" &&
    params.token_file &&
    (params.socket || params.id)
  ) {
    const message =
      "A token file cannot be used with a Workload API socket or a SPIFFE ID.";
    errors.token_file = message;
    if (params.socket) errors.socket = message;
    if (params.id) errors.id = message;
  }
  if (
    params.identity_audience &&
    (params.token_file || isPlatformToken(reference))
  ) {
    errors.identity_audience =
      "A token file, or the platform's own access token, has its own audience: clear this.";
  }
}

function validateExchange({ params }: OidcReference, errors: OidcErrors) {
  if (!params.issuer === !params.token_url) {
    errors.issuer = errors.token_url = params.issuer
      ? "Set an issuer or a token URL, not both."
      : "Set either an issuer or a token URL.";
  }
  if (!params.identity_audience && !params.token_file) {
    errors.identity_audience = "Required: who takes the token to exchange.";
  }
  if (params.client_secret) {
    const { name, key } = splitClientSecret(params.client_secret);
    if (!name || !key || key.includes("/")) {
      errors.client_secret = "Choose a Secret and one of its keys.";
    }
    if (!params.client_id) errors.client_id = "Required with a client secret.";
  }
}

function validateGcp(reference: OidcReference, errors: OidcErrors) {
  const { identity, params } = reference;
  const platform = isPlatformToken(reference);
  if (!params.provider && !platform) {
    errors.provider = "Required unless the identity is Google Cloud too.";
  }
  if (!platform && identity === "azure" && !params.identity_audience) {
    errors.identity_audience =
      "Required for an Azure identity: the application ID URI that the provider allows.";
  }
  if (platform && params.service_account) {
    errors.service_account =
      "Needs a workload identity provider: the metadata server only gives tokens of the pod's own account.";
  }
}

function validateAzure(reference: OidcReference, errors: OidcErrors) {
  const { params } = reference;
  if (!params.scope || /[ \t\r\n]/.test(params.scope)) {
    errors.scope =
      "Exactly one scope is required, such as https://vault.azure.net/.default.";
  }
  if (isPlatformToken(reference)) {
    const message =
      "Needs a tenant ID; the platform's own identity has an identity client ID.";
    if (params.client_id) errors.client_id = message;
    if (params.authority) errors.authority = message;
    return;
  }
  const message = "Required unless the identity is Azure too.";
  if (!params.tenant_id) errors.tenant_id = message;
  if (!params.client_id) errors.client_id = message;
}

const TARGET_VALIDATORS: Record<
  OidcTarget,
  (reference: OidcReference, errors: OidcErrors) => void
> = {
  exchange: validateExchange,
  gcp: validateGcp,
  azure: validateAzure,
};

/** What is missing or does not go together, by the parameter that shows it. */
export function validateOidcReference(reference: OidcReference): OidcErrors {
  const errors: OidcErrors = {};
  validateIdentity(reference, errors);
  TARGET_VALIDATORS[reference.target](reference, errors);
  return errors;
}

function keep(
  params: OidcReference["params"],
  names: readonly OidcParameter[],
): OidcReference["params"] {
  return Object.fromEntries(
    Object.entries(params).filter(([name]) =>
      isOneOf(name, ["identity_audience", ...names]),
    ),
  );
}

export function withOidcIdentity(
  reference: OidcReference,
  identity: OidcIdentity,
): OidcReference {
  return {
    ...reference,
    identity,
    params: keep(reference.params, TARGET_PARAMETERS[reference.target]),
  };
}

export function withOidcTarget(
  reference: OidcReference,
  target: OidcTarget,
): OidcReference {
  return {
    ...reference,
    target,
    params: keep(reference.params, IDENTITY_PARAMETERS[reference.identity]),
  };
}

/** The JSON shape of commons-db's OIDCSource, as in `valueFrom.oidc`. */
export type OidcSource = {
  identity: {
    audience?: string;
    serviceAccount?: { name?: string; tokenFile?: string };
    eksPodIdentity?: { region?: string };
    ec2Instance?: { region?: string };
    spiffe?: { tokenFile?: string; socket?: string; id?: string };
    gcp?: Record<string, never>;
    azure?: { clientID?: string };
  };
  exchange?: {
    issuer?: string;
    tokenURL?: string;
    audience?: string;
    scopes?: string[];
    clientID?: string;
    clientSecretRef?: { name: string; key: string };
  };
  gcp?: { provider?: string; serviceAccount?: string; scopes?: string[] };
  azure?: {
    tenantID?: string;
    clientID?: string;
    scope: string;
    authority?: string;
  };
};

/** Drops the keys that have no value. */
function defined<T extends Record<string, unknown>>(fields: T) {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

function scopeList(scope: string | undefined): string[] | undefined {
  const scopes = scope?.split(/\s+/).filter(Boolean) ?? [];
  return scopes.length > 0 ? scopes : undefined;
}

function identityFields({
  identity,
  params,
}: OidcReference): OidcSource["identity"] {
  const kinds: Record<OidcIdentity, OidcSource["identity"]> = {
    serviceaccount: {
      serviceAccount: defined({
        name: params.name,
        tokenFile: params.token_file,
      }),
    },
    "eks-pod-identity": { eksPodIdentity: defined({ region: params.region }) },
    "ec2-instance": { ec2Instance: defined({ region: params.region }) },
    spiffe: {
      spiffe: defined({
        tokenFile: params.token_file,
        socket: params.socket,
        id: params.id,
      }),
    },
    gcp: { gcp: {} },
    azure: { azure: defined({ clientID: params.identity_client_id }) },
  };
  return {
    ...defined({ audience: params.identity_audience }),
    ...kinds[identity],
  };
}

function targetFields({
  target,
  params,
}: OidcReference): Omit<OidcSource, "identity"> {
  switch (target) {
    case "exchange": {
      const secret = params.client_secret
        ? splitClientSecret(params.client_secret)
        : undefined;
      return {
        exchange: defined({
          issuer: params.issuer,
          tokenURL: params.token_url,
          audience: params.audience,
          scopes: scopeList(params.scope),
          clientID: params.client_id,
          clientSecretRef: secret,
        }),
      };
    }
    case "gcp":
      return {
        gcp: defined({
          provider: params.provider,
          serviceAccount: params.service_account,
          scopes: scopeList(params.scope),
        }),
      };
    case "azure":
      return {
        azure: {
          ...defined({
            tenantID: params.tenant_id,
            clientID: params.client_id,
            authority: params.authority,
          }),
          scope: params.scope ?? "",
        },
      };
  }
}

/** The structured form of a reference that is complete, and undefined for one that is not. */
export function oidcSourceFromReference(ref: string): OidcSource | undefined {
  const { reference } = parseOidcReference(ref);
  if (!reference || Object.keys(validateOidcReference(reference)).length > 0)
    return undefined;
  return { identity: identityFields(reference), ...targetFields(reference) };
}
