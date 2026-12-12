import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INPUT_PANE, SOURCE_PANE, insertedExpressions } from "../../test/expression-playground.test-utils";
import { JSONPathField } from "../../components/JSONPathField";
import {
  JSONPathPlaygroundProvider,
  type JSONPathEvalRequest,
  type JSONPathEvalResult,
} from "../../components/jsonPathPlaygroundContext";
import { JSONPathPlayground } from "./JSONPathPlayground";

vi.mock("monaco-editor", async () => (await import("../../test/expression-playground.test-utils")).monacoEditorStub);
vi.mock("../../monaco/MonacoEditor", async () => (await import("../../test/expression-playground.test-utils")).fakeMonacoEditorModule);

function Field({
  json,
  rows,
  evaluate,
  onSelectPath,
  source,
  initial = "",
}: {
  json: unknown;
  rows?: unknown[];
  evaluate?: (request: JSONPathEvalRequest) => Promise<JSONPathEvalResult>;
  onSelectPath?: (path: string, context: { root?: string }) => void;
  source?: string;
  initial?: string;
}) {
  const [value, setValue] = useState(initial);
  return (
    <JSONPathPlaygroundProvider playground={JSONPathPlayground}>
      <JSONPathField
        aria-label="Records"
        json={json}
        value={value}
        onChange={setValue}
        {...(rows ? { rows } : {})}
        {...(evaluate ? { evaluate } : {})}
        {...(onSelectPath ? { onSelectPath } : {})}
        {...(source ? { source } : {})}
      />
    </JSONPathPlaygroundProvider>
  );
}

// The playground is a lazy chunk: the first test in a file waits for the module
// graph to load, which under a loaded machine outlasts findBy's default second.
async function openPlayground() {
  fireEvent.click(screen.getByRole("button", { name: "Browse Records JSON paths" }));
  fireEvent.click(screen.getByRole("button", { name: "Open playground…" }));
  return screen.findByLabelText<HTMLTextAreaElement>(SOURCE_PANE, {}, { timeout: 10_000 });
}

async function pickFromObjectGraph(key: string) {
  fireEvent.click(screen.getByRole("tab", { name: "Object graph" }));
  fireEvent.click(await screen.findByText(key));
}

beforeEach(() => {
  insertedExpressions.length = 0;
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("JSONPathPlayground", () => {
  it("opens from the dropdown and closes it behind itself", async () => {
    render(<Field json={{ a: 1 }} />);

    await openPlayground();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="tree-picker-popup"]')).toBeNull();
  });

  it("opens the full playground on the field's path, with the sampled row as the input", async () => {
    const row = { metadata: { email: "ada@example.com" } };
    render(<Field json={row} initial="$.metadata.email" />);

    const source = await openPlayground();

    expect(source.value).toBe("$.metadata.email");
    expect(screen.getByLabelText<HTMLTextAreaElement>(INPUT_PANE).value).toBe(JSON.stringify(row, null, 2));
    expect(screen.getByRole("tab", { name: "Object graph" })).toBeInTheDocument();
  });

  it("is a JSONPath playground only: no language to switch to", async () => {
    render(<Field json={{ a: 1 }} />);

    expect((await openPlayground()).dataset.language).toBe("jsonpath");
    expect(screen.queryByText("CEL")).toBeNull();
  });

  it("applies the edited path to the field", async () => {
    render(<Field json={{ messages: [{ payload: "hello" }] }} />);

    fireEvent.change(await openPlayground(), { target: { value: "$.messages[0]" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Records" })).toHaveValue("$.messages[0]");
  });

  it("cancels without touching the field", async () => {
    render(<Field json={{ a: 1 }} initial="$.a" />);

    fireEvent.change(await openPlayground(), { target: { value: "$.b" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Records" })).toHaveValue("$.a");
  });

  it("will not apply an empty path", async () => {
    render(<Field json={{ a: 1 }} />);
    await openPlayground();

    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
  });

  // A JSONPath is the whole expression, so a picked node replaces it: appending
  // `$.metadata` to `$.old` would be two paths run together.
  it("replaces the expression with a clicked node's path", async () => {
    render(<Field json={{ metadata: { email: "ada@example.com" } }} initial="$.old" />);
    const source = await openPlayground();

    await pickFromObjectGraph("metadata");

    expect(insertedExpressions).toEqual(["$.metadata"]);
    await waitFor(() => expect(source.value).toBe("$.metadata"));
  });

  it("makes no request to the gomplate playground API: no /eval, /spec or /examples", async () => {
    const evaluate = vi.fn(async () => ({ matches: [], count: 0 }));
    render(<Field json={{ a: 1 }} evaluate={evaluate} initial="$.a" />);
    await openPlayground();
    await waitFor(() => expect(evaluate).toHaveBeenCalled());

    expect(fetch).not.toHaveBeenCalled();
  });

  describe("rows", () => {
    it("offers every sampled row under All samples, and evaluates each on the field's evaluator", async () => {
      const evaluate = vi.fn(async () => ({ matches: ["x"], count: 1 }));
      const rows = [{ id: 1 }, { id: 2, extra: "only here" }];
      render(<Field json={rows[0]} rows={rows} evaluate={evaluate} initial="$.id" />);
      await openPlayground();
      await waitFor(() => expect(evaluate).toHaveBeenCalledTimes(1));

      fireEvent.click(await screen.findByRole("radio", { name: "All samples · 2" }));
      fireEvent.click(await screen.findByRole("button", { name: /Run all samples/ }));

      await waitFor(() => expect(evaluate).toHaveBeenCalledTimes(3));
      expect(evaluate.mock.calls.slice(1).map(([call]) => call)).toEqual([
        { jsonpath: "$.id", row: rows[0] },
        { jsonpath: "$.id", row: rows[1] },
      ]);
    });

    it("starts from an empty document when nothing was sampled", async () => {
      render(<Field json={{ a: 1 }} rows={[]} />);

      await openPlayground();

      expect(screen.getByLabelText<HTMLTextAreaElement>(INPUT_PANE).value).toBe("{}");
      expect(screen.getByText(/nothing sampled yet/i)).toBeInTheDocument();
    });
  });

  describe("encoded columns", () => {
    it("commits the source a path into a JSON-encoded column is rooted at", async () => {
      const onSelectPath = vi.fn();
      render(<Field json={{ payload: '{"status":"OPEN"}' }} onSelectPath={onSelectPath} />);
      await openPlayground();

      await pickFromObjectGraph("status");

      // onSelectPath writes the root itself, so the banner says it will be set
      // rather than telling the author to go and set it.
      expect(screen.getByText(/Applying it sets the column's/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onSelectPath).toHaveBeenCalledWith("$.status", { root: "payload" });
    });

    it("tells an author who must pair the source by hand to do so", async () => {
      render(<Field json={{ payload: '{"status":"OPEN"}' }} />);
      await openPlayground();

      await pickFromObjectGraph("status");

      // Without onSelectPath the committed path drops the root, so the dialog has
      // to say the pairing is still outstanding.
      expect(screen.getByText(/must be set to/)).toBeInTheDocument();
    });

    // A column that already declares a source has its path written against that
    // column decoded. Evaluating from the row instead would report no matches
    // for a column that works, and invite an author to "fix" it.
    it("evaluates from the column's declared source", async () => {
      const evaluate = vi.fn(async () => ({ matches: ["ada@example.com"], count: 1 }));
      const row = { payload: '{"user":{"email":"ada@example.com"}}', other: 1 };
      render(<Field json={row} source="payload" evaluate={evaluate} initial="$.user.email" />);
      await openPlayground();

      await waitFor(() =>
        expect(evaluate).toHaveBeenCalledWith({ jsonpath: "$.user.email", source: "payload", row }),
      );
      expect(screen.getByText(/already the column's/)).toBeInTheDocument();
    });

    it("keeps the declared source for a path picked inside it", async () => {
      const onSelectPath = vi.fn();
      const row = { payload: '{"user":{"email":"ada@example.com"}}' };
      render(<Field json={row} source="payload" onSelectPath={onSelectPath} initial="$.user.email" />);
      await openPlayground();

      await pickFromObjectGraph("user");
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));

      expect(onSelectPath).toHaveBeenCalledWith("$.user", { root: "payload" });
    });

    it("drops the root for a path picked outside the encoded column", async () => {
      const onSelectPath = vi.fn();
      const row = { payload: '{"user":"ada"}', other: 1 };
      render(<Field json={row} source="payload" onSelectPath={onSelectPath} />);
      await openPlayground();

      await pickFromObjectGraph("other");
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));

      expect(onSelectPath).toHaveBeenCalledWith("$.other", {});
    });
  });

  describe("evaluation", () => {
    it("reports the match count and the field the path is filterable as", async () => {
      const evaluate = vi.fn(async () => ({
        matches: ["ada@example.com"],
        count: 1,
        filterField: "metadata.email",
      }));
      const row = { metadata: { email: "ada@example.com" } };
      render(<Field json={row} evaluate={evaluate} initial="$.metadata.email" />);
      await openPlayground();

      await waitFor(() => expect(screen.getByText("1 match")).toBeInTheDocument());
      expect(screen.getByText("metadata.email")).toBeInTheDocument();
      expect(evaluate).toHaveBeenCalledWith({ jsonpath: "$.metadata.email", row });
    });

    it("says a path that selects a set is not filterable", async () => {
      const evaluate = vi.fn(async () => ({ matches: ["a", "b"], count: 2 }));
      render(<Field json={{ tags: ["a", "b"] }} evaluate={evaluate} initial="$.tags[*]" />);
      await openPlayground();

      await waitFor(() => expect(screen.getByText("2 matches")).toBeInTheDocument());
      expect(screen.getByText(/not filterable unless the column declares/)).toBeInTheDocument();
    });

    it("shows the evaluator's parse error instead of pretending the path matched nothing", async () => {
      const evaluate = vi.fn(async () => ({
        matches: [],
        count: 0,
        error: `jsonpath "$.[" is invalid: expected a child name`,
      }));
      render(<Field json={{ a: 1 }} evaluate={evaluate} initial="$.[" />);
      await openPlayground();

      expect(await screen.findByText(/is invalid: expected a child name/)).toBeInTheDocument();
      expect(screen.queryByText("0 matches")).toBeNull();
    });

    it("can pick a path but not preview it where the field has no evaluator", async () => {
      render(<Field json={{ a: 1 }} initial="$.a" />);
      await openPlayground();

      fireEvent.click(screen.getAllByRole("button", { name: /^Run/ })[0]!);

      expect(await screen.findByText(/has no JSONPath evaluator/)).toBeInTheDocument();
    });
  });
});
