const DELAYS_MS = [250, 1000];

/** HTTP statuses a server may answer differently a moment later. */
export const transientStatus = (status: number): boolean => status === 429 || status >= 500;

/** A failed download worth repeating: the network failed, the body was cut short, or the thrower marked it `transient`. */
function transient(error: unknown): boolean {
  return error instanceof TypeError || error instanceof SyntaxError || (error as { transient?: boolean } | null)?.transient === true;
}

/**
 * Runs a download up to three times. A page needs hundreds of library files on its first visit, so one dropped
 * connection would otherwise fail it. Repeats bypass the HTTP cache, which may hold the cut-off response.
 */
export async function withRetries<T>(download: (init: RequestInit) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await download(attempt ? { cache: "reload" } : {}); }
    catch (error) {
      const delay = DELAYS_MS[attempt];
      if (delay === undefined || !transient(error)) throw error;
      await new Promise((done) => setTimeout(done, delay));
    }
  }
}
