import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UiLogoKubernetes } from "../icons";
import { ConnectionKubernetesContext } from "./ConnectionKubernetesContext";
import type { ConnectionJsonFetcher } from "./connectionSchemaFormExtensions";

const CURRENT = "kind-dev";
const SELECTED = "gke-prod-eu";

const fetcher = (async (url: string) => {
  if (!url.startsWith("/api/v1/connections/contexts")) throw new Error(`unexpected GET ${url}`);
  return { currentContext: CURRENT, contexts: [CURRENT, SELECTED] };
}) as ConnectionJsonFetcher;

describe("ConnectionKubernetesContext", () => {
  it("shows the Kubernetes logo beside the current context and namespace", async () => {
    render(<ConnectionKubernetesContext showNamespace rootValue={{}} onRootChange={() => {}} apiBase="/api/v1" fetcher={fetcher} />);

    const trigger = await screen.findByRole("button", { name: `${CURRENT} / No namespace` });
    const logo = render(<UiLogoKubernetes />).container.querySelector("svg")!;
    expect(trigger.querySelector("svg")?.innerHTML).toBe(logo.innerHTML);
  });

  it("names the connection's own kubecontext over the current one", () => {
    render(
      <ConnectionKubernetesContext
        rootValue={{ properties: { kubecontext: SELECTED } }}
        onRootChange={() => {}}
        apiBase="/api/v1"
        fetcher={fetcher}
      />,
    );

    expect(screen.getByRole("button", { name: new RegExp(SELECTED) })).toBeInTheDocument();
  });
});
