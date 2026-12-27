import { createContext } from "react";

/** How far a file the server is writing has got, as its status address answers. */
export type DownloadStatus = {
  state: "waiting" | "running" | "done" | "failed";
  rows: number;
  /** The file stops short of the rows asked for. */
  truncated?: boolean;
  error?: string;
};

/**
 * Where the progress of a download is answered: given its address and an id, the address to start it at
 * and the one that answers its `DownloadStatus`. Undefined for a download the server does not follow.
 */
export type FollowDownload = (url: string, id: string) => { url: string; statusUrl: string } | undefined;

/** Provided by an app whose server follows downloads; without it an export settles as it starts. */
export const FollowDownloadContext = createContext<FollowDownload | undefined>(undefined);

const POLL_MS = 500;
/** How long the browser may take to start a download before it is taken to have refused it. */
const START_MS = 15_000;

/** Settles when the file is written, failing with why it was not, or not in full. */
export async function followDownload(statusUrl: string, onProgress?: (rows: number) => void): Promise<void> {
  const started = Date.now();
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    const response = await fetch(statusUrl);
    if (!response.ok) throw new Error(`The export's progress is unknown: the server answered ${response.status}`);
    const status = (await response.json()) as DownloadStatus;
    onProgress?.(status.rows);
    if (status.state === "failed") throw new Error(status.error || "The export failed");
    if (status.state === "waiting" && Date.now() - started > START_MS)
      throw new Error("The browser did not start the download. Check that it allows downloads from this page.");
    if (status.state !== "done") continue;
    if (status.truncated)
      throw new Error(
        `The file was saved, but it stops after ${status.rows.toLocaleString()} rows, the most the server writes in this format. Narrow the query to get the rest.`,
      );
    return;
  }
}
