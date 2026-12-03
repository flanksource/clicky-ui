import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProfileMappingPreview } from "./profileMappingPreview";
import { PAYLOAD_TOO_LARGE, SAMPLE_EXPIRED } from "./sampleError";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const sampleId = "sample-1";
const mappedTitle = "Mapped";
const mapping = (extra: Record<string, unknown> = {}) => ({
  rows: [{ title: mappedTitle }],
  document: { node: { kind: "table", columns: [{ name: "title", label: "Title" }], rows: [{ cells: { title: { kind: "text", text: mappedTitle, plain: mappedTitle } } }] } },
  ...extra,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const draft = { profile: "Draft", columns: [{ name: "title" }] };

it("names the retained sample by id and never sends its rows back", async () => {
  const fetcher = vi.fn(async () => json(mapping()));
  vi.stubGlobal("fetch", fetcher);
  render(<ProfileMappingPreview profile={draft} sampleId={sampleId} />);
  expect(await screen.findByText(mappedTitle)).toBeInTheDocument();
  const body = JSON.parse(String((fetcher.mock.calls[0] as unknown as [string, RequestInit])[1].body));
  expect(body).toEqual({ profile: expect.objectContaining({ profile: "Draft" }), sampleId });
  expect(body).not.toHaveProperty("rows");
});

it("asks for a sample instead of fetching when there is none", () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  render(<ProfileMappingPreview profile={draft} sampleId={undefined} />);
  expect(screen.getByText("Run a sample in Query to preview mappings.")).toBeInTheDocument();
  expect(fetcher).not.toHaveBeenCalled();
});

it("says which unresolved columns have no source yet and which read nothing, and opens a column from the warning", async () => {
  const added = "column_7";
  const empty = "owner";
  vi.stubGlobal("fetch", vi.fn(async () => json(mapping({
    unresolvedColumns: [{ name: added, reason: "no_source" }, { name: empty, reason: "no_value" }],
  }))));
  const onSelectColumn = vi.fn();
  render(<ProfileMappingPreview profile={draft} sampleId={sampleId} onSelectColumn={onSelectColumn} />);
  expect(await screen.findByText(mappedTitle)).toBeInTheDocument();
  const warning = screen.getByRole("status", { name: "Unresolved columns" });
  expect(warning).toHaveTextContent(`${added} has no source yet`);
  expect(warning).toHaveTextContent(`No sampled row has a value for ${empty}`);
  fireEvent.click(screen.getByRole("button", { name: added }));
  expect(onSelectColumn).toHaveBeenCalledWith(added);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("keeps the last preview, warnings included, dimmed under a failure, with the service's message and hint", async () => {
  const failure = { error: "the mapping preview request is larger than the 2.0M limit", code: PAYLOAD_TOO_LARGE, hint: "Send fewer or smaller rows." };
  const fetcher = vi.fn()
    .mockImplementationOnce(async () => json(mapping({ unresolvedColumns: [{ name: "owner", reason: "no_value" }] })))
    .mockImplementation(async () => json(failure, 413));
  vi.stubGlobal("fetch", fetcher);
  const onStatusChange = vi.fn();
  const view = render(<ProfileMappingPreview profile={draft} sampleId={sampleId} onStatusChange={onStatusChange} />);
  expect(await screen.findByText(mappedTitle)).toBeInTheDocument();

  view.rerender(<ProfileMappingPreview profile={{ ...draft, columns: [{ name: "title", label: "Edited" }] }} sampleId={sampleId} onStatusChange={onStatusChange} />);

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(failure.error);
  expect(alert).toHaveTextContent(failure.hint);
  expect(alert).toHaveTextContent("last preview that succeeded");
  expect(screen.getByText(mappedTitle)).toBeInTheDocument();
  expect(screen.getByRole("status", { name: "Unresolved columns" })).toHaveClass("opacity-50");
  await waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("failed"));
});

it("samples again, once, when the service no longer holds the sample, reporting an update rather than a failure", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => json({ error: "the sample has expired; run the sample again", code: SAMPLE_EXPIRED }, 410)));
  const onSampleExpired = vi.fn();
  const onStatusChange = vi.fn();
  render(<ProfileMappingPreview profile={draft} sampleId={sampleId} onSampleExpired={onSampleExpired} onStatusChange={onStatusChange} />);
  expect(await screen.findByRole("status", { name: "Sample expired" })).toHaveTextContent("Sampling again");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(onSampleExpired).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("updating"));
  expect(onStatusChange).not.toHaveBeenCalledWith("failed");
});

it("stops sampling again when the replacement sample expires too, before any mapping succeeded", async () => {
  // A service that keeps no sample between requests answers every new id 410.
  const fetcher = vi.fn(async () => json({ error: "the sample has expired; run the sample again", code: SAMPLE_EXPIRED }, 410));
  vi.stubGlobal("fetch", fetcher);
  const onStatusChange = vi.fn();
  const resampledId = "sample-2";
  let view: ReturnType<typeof render> | undefined;
  const onSampleExpired = vi.fn(() =>
    view?.rerender(<ProfileMappingPreview profile={draft} sampleId={resampledId} onSampleExpired={onSampleExpired} onStatusChange={onStatusChange} />)
  );
  view = render(<ProfileMappingPreview profile={draft} sampleId={sampleId} onSampleExpired={onSampleExpired} onStatusChange={onStatusChange} />);

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("not keeping samples between requests");
  expect(onSampleExpired).toHaveBeenCalledTimes(1);
  expect(fetcher).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("failed"));
});

it("samples again after a later expiry once a mapping of the replacement succeeded", async () => {
  const expired = () => json({ error: "the sample has expired; run the sample again", code: SAMPLE_EXPIRED }, 410);
  const fetcher = vi.fn()
    .mockImplementationOnce(async () => expired())
    .mockImplementationOnce(async () => json(mapping()))
    .mockImplementation(async () => expired());
  vi.stubGlobal("fetch", fetcher);
  const onSampleExpired = vi.fn();
  const view = render(<ProfileMappingPreview profile={draft} sampleId={sampleId} onSampleExpired={onSampleExpired} />);
  await waitFor(() => expect(onSampleExpired).toHaveBeenCalledTimes(1));

  view.rerender(<ProfileMappingPreview profile={draft} sampleId="sample-2" onSampleExpired={onSampleExpired} />);
  expect(await screen.findByText(mappedTitle)).toBeInTheDocument();

  view.rerender(<ProfileMappingPreview profile={{ ...draft, columns: [{ name: "title", label: "Edited" }] }} sampleId="sample-2" onSampleExpired={onSampleExpired} />);
  await waitFor(() => expect(onSampleExpired).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("previews mapped columns and opens canonical trace details without rerunning the source", async () => {
  const canonical = {
    traceId: "trace",
    spanId: "root",
    startedAt: "2026-11-02T10:00:00Z",
    durationMs: 0.25,
    service: "checkout",
    operation: "GET /orders",
    status: "unset",
  };
  const rows = [{ _trace: canonical, title: "Mapped root" }];
  const fetcher = vi
    .fn()
    .mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            rows,
            document: {
              node: {
                kind: "table",
                columns: [{ name: "title", label: "Request" }],
                rows: [
                  {
                    cells: {
                      title: {
                        kind: "text",
                        text: "Mapped root",
                        plain: "Mapped root",
                      },
                    },
                  },
                ],
              },
            },
          }),
          { status: 200 },
        ),
    );
  vi.stubGlobal("fetch", fetcher);
  const profile = {
    _id: "editor-only",
    profile: "Draft",
    render: "traces",
    columns: [{ name: "title", label: "Request" }],
  };
  const view = render(<ProfileMappingPreview profile={profile} sampleId={sampleId} />);
  expect(await screen.findByText("Mapped root")).toBeInTheDocument();
  expect(screen.getByText("Request")).toBeInTheDocument();
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  fireEvent.click(screen.getByText("Mapped root"));
  expect(
    screen.getByRole("button", { name: "Back to traces" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Back to traces" }));
  expect(screen.getByText("Mapped root")).toBeInTheDocument();
  view.rerender(
    <ProfileMappingPreview
      profile={{
        ...profile,
        columns: [{ name: "title", label: "Edited request" }],
      }}
      sampleId={sampleId}
    />,
  );
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  expect(
    fetcher.mock.calls.every((call) =>
      String(call[0]).endsWith("/profile/sample/mapping"),
    ),
  ).toBe(true);
  expect(JSON.parse(fetcher.mock.calls[0]![1].body).profile).not.toHaveProperty(
    "_id",
  );
});
