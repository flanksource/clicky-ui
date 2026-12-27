import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { exportScopeOptions } from "./clicky-download";
import { FollowDownloadContext, type FollowDownload } from "./clicky-download-status";
import { useClickyTableMenu } from "./useClickyTableMenu";

function Menu() {
  const { actions, dialog } = useClickyTableMenu({ url: "/rows", download: { formats: ["csv"], scopes: ["all"] } });
  return (
    <>
      <button type="button" onClick={() => actions[0]?.onSelect?.()}>
        Open
      </button>
      {dialog}
    </>
  );
}

const download = () => {
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  fireEvent.click(screen.getByRole("button", { name: "Download" }));
};
const frame = () => document.querySelector("iframe")?.getAttribute("src") ?? "";

describe("followed downloads", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.querySelector("iframe")?.remove();
  });

  it("shows the rows written, then why the file stops short", async () => {
    const answers = [
      { state: "running", rows: 5000 },
      { state: "done", rows: 9000, truncated: true },
    ];
    const fetcher = vi.fn(async () => new Response(JSON.stringify(answers.shift())));
    vi.stubGlobal("fetch", fetcher);
    const follow: FollowDownload = (url, id) => ({ url: `${url}&id=${id}`, statusUrl: `/status/${id}` });
    render(
      <FollowDownloadContext.Provider value={follow}>
        <Menu />
      </FollowDownloadContext.Provider>,
    );
    download();

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("5,000 rows so far"));
    expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent("stops after 9,000 rows");
    const id = new URL(frame(), "http://localhost").searchParams.get("id");
    expect(fetcher).toHaveBeenCalledWith(`/status/${id}`);
  });

  it("settles as it starts a download the server does not follow", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    render(
      <FollowDownloadContext.Provider value={() => undefined}>
        <Menu />
      </FollowDownloadContext.Provider>,
    );
    download();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(frame()).toContain("/rows?");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("names a format's limit only where the rows might pass it", () => {
    const notes = (total: number | undefined) =>
      exportScopeOptions(
        { scopes: ["page", "all"], formatMaxRows: { csv: 1000 } },
        { page: 0, pageSize: 100, onPageChange: () => undefined, ...(total === undefined ? {} : { total }) },
      ).map((option) => option.note?.("csv"));
    expect(notes(500)).toEqual([undefined, undefined]);
    expect(notes(5000)).toEqual([undefined, "Limited to 1,000 rows"]);
    expect(notes(undefined)).toEqual([undefined, "Limited to 1,000 rows"]);
  });
});
