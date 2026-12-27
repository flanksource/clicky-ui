import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadFollowed, exportScopeOptions } from "./clicky-download";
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
    const id = new URL(frame(), "http://localhost").searchParams.get("id");
    expect(await screen.findByRole("alert", {}, { timeout: 3000 })).toHaveTextContent("stops after 9,000 rows");
    expect(fetcher).toHaveBeenCalledWith(`/status/${id}`);
    expect(frame()).toBe("");
  });

  it("gives downloads at the same time a frame each", async () => {
    let state = "running";
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ state, rows: 1 }))));
    const downloads = ["/a", "/b"].map((url) => downloadFollowed({ url, statusUrl: `${url}/status` }));
    expect([...document.querySelectorAll("iframe")].map((each) => each.getAttribute("src"))).toEqual(["/a", "/b"]);
    state = "done";
    await Promise.all(downloads);
    expect(document.querySelector("iframe")).toBeNull();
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
