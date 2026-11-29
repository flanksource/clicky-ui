import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INPUT_PANE, SOURCE_PANE, insertedExpressions } from "../../test/expression-playground.test-utils";
import { CelEditorDialog, CelTestButton } from "./celEditor";
import { profileCelEnvironment, type CelEnvironment, type CelResponse, type CelScope } from "./celExpression";

vi.mock("monaco-editor", async () => (await import("../../test/expression-playground.test-utils")).monacoEditorStub);
vi.mock("../../monaco/MonacoEditor", async () => (await import("../../test/expression-playground.test-utils")).fakeMonacoEditorModule);

const ROWS = [
  { message: "Timeout after 5006ms", level: "ERROR" },
  { message: "\tat com.acme.pay.Gateway.charge", level: "ERROR" },
  { message: "Timeout after 31ms", level: "WARN" },
];

const EXPRESSION = 'int(row.message.split("after ")[1].split("ms")[0])';

const AS_JSON = (row: unknown) => JSON.stringify(row, null, 2);

/** The engine answering per row: the first sampled row evaluates, the rest read nothing. */
const PARTIAL: CelResponse = { results: [{ index: 0, value: 5006, type: "int" }] };

function environmentAnswering(
  response: CelResponse = PARTIAL,
  overrides: Partial<CelEnvironment> = {},
): CelEnvironment {
  return { ...profileCelEnvironment("row"), evaluate: vi.fn(async () => response), ...overrides };
}

function renderDialog({
  scope = environmentAnswering() as CelScope | CelEnvironment,
  value = EXPRESSION,
  rows = ROWS as Record<string, unknown>[],
  onChange = vi.fn(),
  onClose = vi.fn(),
} = {}) {
  render(<CelEditorDialog value={value} scope={scope} rows={rows} title="timeout_ms" onChange={onChange} onClose={onClose} />);
  return { onChange, onClose };
}

// The playground is a lazy chunk: the first test in a file waits for the module
// graph to load, which under a loaded machine outlasts findBy's default second.
async function sourcePane() {
  return screen.findByLabelText<HTMLTextAreaElement>(SOURCE_PANE, {}, { timeout: 10_000 });
}

beforeEach(() => {
  insertedExpressions.length = 0;
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CelEditorDialog", () => {
  it("opens the full playground on the expression, with the first sampled row as the input", async () => {
    renderDialog();

    expect((await sourcePane()).value).toBe(EXPRESSION);
    expect(screen.getByLabelText<HTMLTextAreaElement>(INPUT_PANE).value).toBe(AS_JSON(ROWS[0]));
    expect(screen.getByRole("tab", { name: "Object graph" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Functions/ })).toBeInTheDocument();
  });

  it("is a CEL playground only: no language to switch to", async () => {
    renderDialog();

    expect((await sourcePane()).dataset.language).toBe("cel");
    expect(screen.queryByText("JSONPath")).toBeNull();
    expect(screen.queryByText("Go template")).toBeNull();
  });

  it("evaluates on the environment's own engine, against the input as one row", async () => {
    const environment = environmentAnswering();
    renderDialog({ scope: environment });

    await waitFor(() => expect(environment.evaluate).toHaveBeenCalledWith(EXPRESSION, [ROWS[0]]));
    expect(await screen.findByText("int")).toBeInTheDocument();
  });

  it("evaluates what the author edited, not the expression the dialog opened with", async () => {
    const environment = environmentAnswering();
    renderDialog({ scope: environment });

    fireEvent.change(await sourcePane(), { target: { value: "row.level" } });

    await waitFor(() => expect(environment.evaluate).toHaveBeenCalledWith("row.level", [ROWS[0]]));
  });

  it("says why an input that is not YAML or JSON cannot be evaluated, and does not call the engine for it", async () => {
    const environment = environmentAnswering();
    renderDialog({ scope: environment });
    await sourcePane();
    await waitFor(() => expect(environment.evaluate).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText(INPUT_PANE), { target: { value: "a: [unterminated" } });

    expect(await screen.findByText(/The input is not valid YAML or JSON/)).toBeInTheDocument();
    expect(environment.evaluate).toHaveBeenCalledTimes(1);
  });

  it("applies the edited expression and closes", async () => {
    const { onChange, onClose } = renderDialog();

    fireEvent.change(await sourcePane(), { target: { value: "row.level" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onChange).toHaveBeenCalledWith("row.level");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("applies the expression it opened with when nothing was edited", async () => {
    const { onChange } = renderDialog();
    await sourcePane();

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onChange).toHaveBeenCalledWith(EXPRESSION);
  });

  it("cancels without writing anything back", async () => {
    const { onChange, onClose } = renderDialog();

    fireEvent.change(await sourcePane(), { target: { value: "row.level" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onChange).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("makes no request to the gomplate playground API: no /eval, /spec or /examples", async () => {
    const environment = environmentAnswering();
    renderDialog({ scope: environment });
    await waitFor(() => expect(environment.evaluate).toHaveBeenCalled());

    expect(fetch).not.toHaveBeenCalled();
  });

  describe("samples", () => {
    it("offers every sampled row under All samples, named by position", async () => {
      renderDialog();
      await sourcePane();

      fireEvent.click(await screen.findByRole("radio", { name: "All samples · 3" }));

      const list = await screen.findByRole("list", { name: "Samples" });
      expect(within(list).getAllByRole("listitem").map((item) => item.textContent?.split("not run")[0])).toEqual([
        "row 1",
        "row 2",
        "row 3",
      ]);
    });

    it("evaluates each sampled row, in order, on the same engine", async () => {
      const environment = environmentAnswering();
      renderDialog({ scope: environment });
      await sourcePane();
      await waitFor(() => expect(environment.evaluate).toHaveBeenCalledTimes(1));

      fireEvent.click(await screen.findByRole("radio", { name: "All samples · 3" }));
      fireEvent.click(await screen.findByRole("button", { name: /Run all samples/ }));

      await waitFor(() => expect(environment.evaluate).toHaveBeenCalledTimes(1 + ROWS.length));
      expect((environment.evaluate as ReturnType<typeof vi.fn>).mock.calls.slice(1)).toEqual(
        ROWS.map((row) => [EXPRESSION, [row]]),
      );
    });

    it("names rows the way the host does", async () => {
      const environment = environmentAnswering(PARTIAL, { rowLabel: (row) => String(row.level) + ":" + String(row.message).length });
      renderDialog({ scope: environment });
      await sourcePane();

      fireEvent.click(await screen.findByRole("radio", { name: "All samples · 3" }));

      const list = await screen.findByRole("list", { name: "Samples" });
      expect(within(list).getAllByRole("listitem")[0]).toHaveTextContent("ERROR:20");
    });

    it("has no All samples view for a single row", async () => {
      renderDialog({ rows: [ROWS[0]!] });
      await sourcePane();

      expect(screen.queryByRole("radio", { name: /All samples/ })).toBeNull();
    });

    it("starts from an empty document, and says so, when nothing was sampled", async () => {
      renderDialog({ rows: [] });

      expect((await screen.findByLabelText<HTMLTextAreaElement>(INPUT_PANE)).value).toBe("{}");
      expect(screen.getByText(/nothing sampled yet/)).toBeInTheDocument();
    });
  });

  describe("paths", () => {
    it("writes a clicked field into the expression through the row binding", async () => {
      renderDialog();
      await sourcePane();

      fireEvent.click(screen.getByRole("tab", { name: "Object graph" }));
      fireEvent.click(await screen.findByText("message"));

      expect(insertedExpressions).toEqual(["row.message"]);
      expect((await sourcePane()).value).toBe(`${EXPRESSION}row.message`);
    });

    it("writes the decoder a JSON-encoded column needs", async () => {
      renderDialog({ rows: [{ payload: '{"user":"ada"}' }] });
      await sourcePane();

      fireEvent.click(screen.getByRole("tab", { name: "Object graph" }));
      fireEvent.click(await screen.findByText("payload"));

      expect(insertedExpressions).toEqual(["row.payload.JSON()"]);
    });
  });

  describe("scope", () => {
    it("names the scope it was opened in, which the document itself never records", async () => {
      renderDialog({ scope: "batch" });
      await sourcePane();

      expect(screen.getByText("Batch scope")).toBeInTheDocument();
    });

    it("keeps the batch variables the input document cannot show in view", async () => {
      renderDialog({ scope: "batch" });
      await sourcePane();

      for (const name of ["batch", "first", "last", "count"]) {
        expect(screen.getByText(name, { selector: "code" })).toBeInTheDocument();
      }
      expect(screen.getByText(/the grouped rows, oldest first/)).toBeInTheDocument();
    });

    it("judges a filter's result as a boolean", async () => {
      const matcher = environmentAnswering(
        { results: [{ index: 0, value: 3, type: "int" }] },
        { predicate: true },
      );
      renderDialog({ scope: matcher });

      expect(await screen.findByText("Boolean")).toBeInTheDocument();
      expect(await screen.findByText("A filter must return true or false, not int.")).toBeInTheDocument();
    });

    it("runs a host's own environment, not a profile's", async () => {
      const environment: CelEnvironment = {
        id: "access-rule",
        label: "Access rule",
        rowName: "",
        rowNoun: "user",
        predicate: true,
        bindings: () => [{ name: "groups", detail: "list · the user's groups" }],
        evaluate: vi.fn(async () => ({ results: [{ index: 0, value: true, type: "bool" }] })),
        rowLabel: (row) => String(row.user),
      };
      renderDialog({ scope: environment, value: '"OM Super" in groups', rows: [{ user: "alice", groups: ["OM Super"] }, { user: "bob", groups: [] }] });

      expect(await screen.findByText("Access rule")).toBeInTheDocument();
      await waitFor(() => expect(environment.evaluate).toHaveBeenCalledWith('"OM Super" in groups', [{ user: "alice", groups: ["OM Super"] }]));
      fireEvent.click(await screen.findByRole("radio", { name: "All samples · 2" }));
      expect(within(await screen.findByRole("list", { name: "Samples" })).getAllByRole("listitem")[1]).toHaveTextContent("bob");
    });
  });
});

describe("CelTestButton", () => {
  it("opens the playground on the sampled records only, and writes the applied expression back", async () => {
    const onChange = vi.fn();
    render(
      <CelTestButton
        value={EXPRESSION}
        scope={environmentAnswering()}
        rows={[...ROWS, "not a record", ["nor", "this"]]}
        title="timeout_ms"
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Test" }));
    await sourcePane();
    expect(screen.getByRole("radio", { name: "All samples · 3" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onChange).toHaveBeenCalledWith(EXPRESSION);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
