/** The export the server answers url with, or its reason for refusing. */
export async function fetchExport(url: string, init?: RequestInit): Promise<Response> {
  const response = init ? await fetch(url, init) : await fetch(url);
  if (!response.ok) throw new Error((await response.text()).trim() || `the server answered ${response.status}`);
  return response;
}

/** Saves an export under the name the server gave it. */
export async function saveExport(response: Response, fallbackName: string): Promise<void> {
  const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? fallbackName;
  const href = URL.createObjectURL(await response.blob());
  Object.assign(document.createElement("a"), { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
