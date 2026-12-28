import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { composeStories } from "@storybook/react-vite";
import {
  SecretKeySelector,
  type SecretKeyValue,
  type SecretKeySelectorProps,
} from "./SecretKeySelector";
import { parseSecretRef, serializeSecretRef } from "./SecretKeySelector.model";
import * as stories from "./SecretKeySelector.stories";

const loadResources = () =>
  Promise.resolve([{ name: "sts", keys: ["key", "other"] }]);
const loadServiceAccounts = () => Promise.resolve([{ name: "reader" }]);

/** Round-trips through the reference string on every change, as a form does. */
function StringHost({
  initial,
  onString,
  ...props
}: Partial<SecretKeySelectorProps> & {
  initial: string;
  onString: (next: string) => void;
}) {
  const [raw, setRaw] = useState(initial);
  return (
    <SecretKeySelector
      {...props}
      value={parseSecretRef(raw)}
      onChange={(next: SecretKeyValue | undefined) => {
        const serialized = serializeSecretRef(next);
        setRaw(serialized);
        onString(serialized);
      }}
      sources={["secret", "oidc"]}
    />
  );
}

function renderHost(initial: string) {
  const onString = vi.fn();
  render(
    <StringHost
      initial={initial}
      onString={onString}
      loadResources={loadResources}
      loadServiceAccounts={loadServiceAccounts}
    />,
  );
  return onString;
}

const textbox = (name: string) => screen.getByRole("textbox", { name });
const combobox = (name: string) => screen.getByRole("combobox", { name });
const type = (name: string, value: string) =>
  fireEvent.change(textbox(name), { target: { value } });

async function choose(name: string, option: string | RegExp) {
  fireEvent.focus(combobox(name));
  fireEvent.mouseDown(await screen.findByRole("option", { name: option }));
}

describe("SecretKeySelector oidc source", () => {
  it("starts on a service account exchange and says what is missing", async () => {
    const onString = renderHost("secret://db/password");
    await choose("Secret value source", "OIDC");

    expect(onString).toHaveBeenLastCalledWith(
      "oidc://serviceaccount?target=exchange",
    );
    expect(
      screen.getAllByText("Set either a service account name or a token file."),
    ).toHaveLength(2);
    expect(
      screen.getAllByText("Set either an issuer or a token URL."),
    ).toHaveLength(2);
    expect(combobox("Service account")).toHaveAttribute("aria-invalid", "true");
    expect(textbox("Issuer URL")).toHaveAttribute("aria-invalid", "true");
  });

  it("builds the reference as its fields are filled, then has no errors", async () => {
    const onString = renderHost("oidc://serviceaccount?target=exchange");

    expect(combobox("Service account")).toHaveValue("");
    await choose("Service account", "reader");
    expect(combobox("Service account")).toHaveValue("reader");
    type("Identity audience", "https://sts.acme.dev");
    type("Issuer URL", "https://sts.acme.dev");
    type("Access token audience", "orders-api");
    type("Scopes", "read ");
    expect(textbox("Scopes")).toHaveValue("read ");
    type("Scopes", "read write");

    expect(onString).toHaveBeenLastCalledWith(
      "oidc://serviceaccount?audience=orders-api&identity_audience=https%3A%2F%2Fsts.acme.dev&issuer=https%3A%2F%2Fsts.acme.dev&name=reader&scope=read+write&target=exchange",
    );
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
  });

  it("flags a token file together with a name", () => {
    renderHost("oidc://serviceaccount?name=reader&target=exchange");
    type("Token file", "/var/run/token");
    expect(
      screen.getAllByText(
        "Set a service account name or a token file, not both.",
      ),
    ).toHaveLength(2);
  });

  it("offers the EC2 instance role with its region", async () => {
    const onString = renderHost("oidc://gcp?target=exchange");

    await choose("Identity", "EC2 instance role");
    expect(onString).toHaveBeenLastCalledWith(
      "oidc://ec2-instance?target=exchange",
    );
    expect(
      screen.getByText("Defaults to AWS_REGION, then the instance's region"),
    ).toBeInTheDocument();
    expect(textbox("Identity audience")).toHaveAttribute(
      "aria-invalid",
      "true",
    );

    type("AWS region", "eu-west-1");
    expect(onString).toHaveBeenLastCalledWith(
      "oidc://ec2-instance?region=eu-west-1&target=exchange",
    );
  });

  it("shows only the fields the identity and target take", async () => {
    const onString = renderHost(
      "oidc://serviceaccount?name=reader&target=exchange",
    );
    expect(screen.queryByRole("textbox", { name: "Tenant ID" })).toBeNull();

    await choose("Identity", "Google Cloud");
    await choose("Access token", "Google access token");

    expect(onString).toHaveBeenLastCalledWith("oidc://gcp?target=gcp");
    expect(textbox("Workload identity provider")).not.toHaveAttribute(
      "aria-invalid",
    );
    for (const name of ["Issuer URL", "Identity audience", "Token file"]) {
      expect(screen.queryByRole("textbox", { name })).toBeNull();
    }
    expect(
      screen.queryByRole("combobox", { name: "Service account" }),
    ).toBeNull();
  });

  it("writes the client secret as a reference chosen by name and key", async () => {
    const onString = renderHost(
      "oidc://gcp?client_id=orders&identity_audience=a&issuer=i&target=exchange",
    );

    await choose("Client secret name", "sts");
    expect(
      screen.getByText("Choose a Secret and one of its keys."),
    ).toBeInTheDocument();
    expect(combobox("Client secret name")).toHaveValue("sts");
    await choose("Client secret key", "key");

    expect(onString).toHaveBeenLastCalledWith(
      "oidc://gcp?client_id=orders&client_secret=secret%3A%2F%2Fsts%2Fkey&identity_audience=a&issuer=i&target=exchange",
    );
  });

  it.each([
    "oidc://substrate?target=gcp&provider=x",
    "oidc://gcp?target=exchange&client_secret=hunter2",
  ])("keeps and shows the unreadable %s", (ref) => {
    const onString = renderHost(ref);
    expect(textbox("OIDC reference")).toHaveValue(ref);
    expect(textbox("OIDC reference")).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByText(/^Cannot read this reference:/),
    ).toBeInTheDocument();
    expect(onString).not.toHaveBeenCalled();
  });

  it("shows the form once the text can be read", () => {
    renderHost("oidc://substrate?target=gcp");
    type("OIDC reference", "oidc://gcp?target=gcp");
    expect(combobox("Identity")).toHaveValue("Google Cloud");
  });

  it("keeps the reference when its own source is picked again", async () => {
    const onString = renderHost("oidc://gcp?target=gcp");
    await choose("Secret value source", "OIDC");
    expect(onString).not.toHaveBeenCalled();
  });

  it("is not offered unless the host lists it", async () => {
    render(<SecretKeySelector value={undefined} onChange={vi.fn()} />);
    fireEvent.focus(combobox("Secret value source"));
    await waitFor(() =>
      expect(
        screen.getByRole("option", { name: "Secret" }),
      ).toBeInTheDocument(),
    );
    expect(screen.queryByRole("option", { name: "OIDC" })).toBeNull();
  });
});

describe("SecretKeySelector oidc stories", () => {
  const composed = composeStories(stories);

  it.each([
    ["OidcTokenExchange", composed.OidcTokenExchange],
    ["OidcIncomplete", composed.OidcIncomplete],
    ["OidcUnreadable", composed.OidcUnreadable],
  ])("renders %s", (_, Story) => {
    render(<Story />);
    expect(
      document.querySelector('[data-slot="secret-oidc-fields"]'),
    ).not.toBeNull();
  });
});
