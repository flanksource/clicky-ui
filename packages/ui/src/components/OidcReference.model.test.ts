import { describe, expect, it } from "vitest";
// Copied verbatim from flanksource/commons-db types/testdata/oidc_references.json,
// the string contract that types/envvar_oidc.go tests itself against. Re-copy it
// when the grammar there changes.
import fixtures from "./oidc_references.fixture.json";
import {
  formatOidcReference,
  oidcSourceFromReference,
  oidcVisibleParameters,
  parseOidcReference,
  validateOidcReference,
  withOidcIdentity,
  withOidcTarget,
  type OidcReference,
} from "./OidcReference.model";
import { parseSecretRef, serializeSecretRef } from "./SecretKeySelector.model";

function read(ref: string): OidcReference {
  const parsed = parseOidcReference(ref);
  if (!parsed.reference)
    throw new Error(`${ref} is unreadable: ${parsed.error}`);
  return parsed.reference;
}

/** What is wrong with a string: that it cannot be read, or its field errors. */
function problems(ref: string): string[] {
  const parsed = parseOidcReference(ref);
  return parsed.reference
    ? Object.keys(validateOidcReference(parsed.reference))
    : [parsed.error];
}

const INVALID: Record<keyof typeof fixtures.invalid, string[] | RegExp> = {
  "no identity": /identity of serviceaccount/,
  "an unknown identity": /identity of serviceaccount/,
  "no target": /target of exchange, gcp or azure/,
  "an unknown target": /target of exchange, gcp or azure/,
  "an unknown parameter": /unknown parameter "tenant_id"/,
  "a repeated parameter": /parameter "scope" is there 2 times/,
  "a service account without a name": ["name", "token_file"],
  "a name and a token file": ["name", "token_file"],
  "an audience for a token file": ["identity_audience"],
  "an exchange without an issuer": ["issuer", "token_url"],
  "an exchange without an identity audience": ["identity_audience"],
  "a client secret that is no reference":
    /client_secret has to be secret:\/\/name\/key/,
  "Google without a provider, from elsewhere": ["provider"],
  "Google from Azure without an audience": ["identity_audience"],
  "Entra without a tenant, from elsewhere": ["tenant_id", "client_id"],
  "Entra without a scope": ["scope"],
  "Entra with a line break in the scope": ["scope"],
  "an audience missing for an EC2 instance": ["identity_audience"],
};

describe("oidc reference fixtures", () => {
  it.each(Object.entries(fixtures.valid))(
    "reads and writes %s byte for byte",
    (_, ref) => {
      expect(problems(ref)).toEqual([]);
      expect(formatOidcReference(read(ref))).toBe(ref);
      expect(serializeSecretRef(parseSecretRef(ref))).toBe(ref);
    },
  );

  it("has an expectation for every invalid fixture", () => {
    expect(Object.keys(INVALID).sort()).toEqual(
      Object.keys(fixtures.invalid).sort(),
    );
  });

  it.each(Object.entries(fixtures.invalid))("rejects %s", (name, ref) => {
    const expected = INVALID[name as keyof typeof fixtures.invalid];
    if (expected instanceof RegExp) {
      expect(problems(ref)).toEqual([expect.stringMatching(expected)]);
    } else {
      expect(problems(ref).sort()).toEqual([...expected].sort());
    }
    expect(serializeSecretRef(parseSecretRef(ref))).toBe(ref);
    expect(oidcSourceFromReference(ref)).toBeUndefined();
  });
});

describe("parseOidcReference", () => {
  it.each([
    ["a broken percent escape", "oidc://gcp?target=gcp&scope=%zz"],
    ["a semicolon", "oidc://gcp?target=gcp;scope=a"],
  ])("cannot read %s", (_, ref) => {
    expect(problems(ref)).toEqual([expect.stringMatching(/not a URL query/)]);
  });

  it("does not repeat a literal client secret in its error", () => {
    const ref =
      "oidc://gcp?target=exchange&client_secret=hunter2&identity_audience=a&issuer=i";
    expect(problems(ref).join()).not.toContain("hunter2");
  });

  it("encodes the characters encodeURIComponent leaves alone as Go does", () => {
    const written = formatOidcReference({
      identity: "gcp",
      target: "exchange",
      params: { audience: "a b+c!'()*~-._", issuer: "%20" },
    });
    expect(written).toBe(
      "oidc://gcp?audience=a+b%2Bc%21%27%28%29%2A~-._&issuer=%2520&target=exchange",
    );
    expect(read(written).params).toEqual({
      audience: "a b+c!'()*~-._",
      issuer: "%20",
    });
  });
});

describe("validateOidcReference", () => {
  it.each([
    [
      "a spiffe token file with a socket",
      "oidc://spiffe?provider=p&socket=s&target=gcp&token_file=%2Ft",
      ["socket", "token_file"],
    ],
    [
      "a platform token with an audience",
      "oidc://gcp?identity_audience=a&target=gcp",
      ["identity_audience"],
    ],
    [
      "a platform token acting as another account",
      "oidc://gcp?service_account=a&target=gcp",
      ["service_account"],
    ],
    [
      "Azure's token with another client and cloud",
      "oidc://azure?authority=a&client_id=c&scope=s&target=azure",
      ["authority", "client_id"],
    ],
    ["two Azure scopes", "oidc://azure?scope=a+b&target=azure", ["scope"]],
    [
      "a client secret without a client",
      "oidc://gcp?client_secret=secret%3A%2F%2Fs%2Fk&identity_audience=a&issuer=i&target=exchange",
      ["client_id"],
    ],
    [
      "a client secret without a key",
      "oidc://gcp?client_id=c&client_secret=secret%3A%2F%2Fs%2F&identity_audience=a&issuer=i&target=exchange",
      ["client_secret"],
    ],
    [
      "an issuer and a token URL",
      "oidc://gcp?identity_audience=a&issuer=i&target=exchange&token_url=t",
      ["issuer", "token_url"],
    ],
    [
      "a token file in place of an audience",
      "oidc://spiffe?issuer=i&target=exchange&token_file=%2Ft",
      [],
    ],
  ])("flags %s", (_, ref, fields) => {
    expect(problems(ref).sort()).toEqual(fields);
  });
});

describe("oidcVisibleParameters", () => {
  it("lists what the identity and target take", () => {
    expect(
      oidcVisibleParameters(read("oidc://eks-pod-identity?target=azure")),
    ).toEqual([
      "region",
      "identity_audience",
      "tenant_id",
      "client_id",
      "scope",
      "authority",
    ]);
  });

  it.each([
    ["a token file", "oidc://serviceaccount?target=exchange&token_file=%2Ft"],
    ["the platform's own token", "oidc://gcp?target=gcp"],
  ])("leaves out the identity audience for %s", (_, ref) => {
    expect(oidcVisibleParameters(read(ref))).not.toContain("identity_audience");
  });

  it("keeps an audience that has to be cleared", () => {
    expect(
      oidcVisibleParameters(read("oidc://gcp?identity_audience=a&target=gcp")),
    ).toContain("identity_audience");
  });
});

describe("changing the pair", () => {
  const start = read(
    "oidc://spiffe?client_id=app&identity_audience=a&socket=unix%3A%2F%2Fs&target=azure&tenant_id=t",
  );

  it("drops the identity's parameters with the identity", () => {
    expect(formatOidcReference(withOidcIdentity(start, "azure"))).toBe(
      "oidc://azure?client_id=app&identity_audience=a&target=azure&tenant_id=t",
    );
  });

  it("drops the target's parameters with the target", () => {
    expect(formatOidcReference(withOidcTarget(start, "exchange"))).toBe(
      "oidc://spiffe?identity_audience=a&socket=unix%3A%2F%2Fs&target=exchange",
    );
  });
});

describe("oidcSourceFromReference", () => {
  it("gives an EC2 instance role as identity.ec2Instance", () => {
    expect(
      oidcSourceFromReference(fixtures.valid["EC2 instance to any provider"]),
    ).toEqual({
      identity: { audience: "sts", ec2Instance: { region: "eu-west-1" } },
      exchange: { issuer: "https://sts.acme.dev" },
    });
  });

  it("gives the structure that commons-db reads", () => {
    expect(
      oidcSourceFromReference(
        fixtures.valid["token file to a token URL, with a client"],
      ),
    ).toEqual({
      identity: {
        serviceAccount: { tokenFile: "/var/run/secrets/tokens/sts" },
      },
      exchange: {
        tokenURL: "https://sts.acme.dev/token",
        clientID: "orders",
        clientSecretRef: { name: "sts", key: "key" },
      },
    });
    expect(
      oidcSourceFromReference(
        fixtures.valid["service account to any provider"],
      ),
    ).toEqual({
      identity: {
        audience: "https://sts.acme.dev",
        serviceAccount: { name: "reader" },
      },
      exchange: {
        issuer: "https://sts.acme.dev",
        audience: "orders-api",
        scopes: ["read", "write"],
      },
    });
    expect(oidcSourceFromReference(fixtures.valid["Azure to Google"])).toEqual({
      identity: { audience: "api://google", azure: { clientID: "app" } },
      gcp: {
        provider:
          "projects/1/locations/global/workloadIdentityPools/p/providers/x",
      },
    });
    expect(
      oidcSourceFromReference(fixtures.valid["Google's own access token"]),
    ).toEqual({
      identity: { gcp: {} },
      gcp: {
        scopes: ["https://www.googleapis.com/auth/devstorage.read_only"],
      },
    });
  });
});
