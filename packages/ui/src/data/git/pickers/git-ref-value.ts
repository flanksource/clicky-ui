import type { GitRefOption } from "./types";

/** The ref string picking an option selects: a qualified branch or tag, or a pull request's head commit. */
export function gitRefValue(item: GitRefOption): string {
  return item.kind === "pull-request" ? item.sha : `${item.kind === "tag" ? "refs/tags/" : "refs/heads/"}${item.name}`;
}
