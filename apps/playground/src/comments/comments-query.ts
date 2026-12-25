import { readJson, requestJson, send } from "../api";
import { queryClient } from "../query-client";
import type { PageComment } from "./useComments";
import { COMMENTS_ROUTE } from "../routes";

export const COMMENTS_KEY = ["comments"] as const;

/** `etag` is what the next poll sends, so an unchanged list is not sent again. */
export type CommentList = { etag: string | null; comments: PageComment[] };

/** The key of one page's list, or with `null` of every page's. */
export const commentListKey = (page: string | null) => (page === null ? ([...COMMENTS_KEY, "all"] as const) : ([...COMMENTS_KEY, "page", page] as const));

const listUrl = (filter: { page?: string; unresolved?: boolean }) => {
  const params = new URLSearchParams();
  if (filter.page !== undefined) params.set("page", filter.page);
  if (filter.unresolved) params.set("unresolved", "true");
  const query = params.toString();
  return query === "" ? COMMENTS_ROUTE : `${COMMENTS_ROUTE}?${query}`;
};

/** A prompt run's comment is authored by the prompt. */
const named = (comments: PageComment[]) => comments.map((comment) => comment.promptRun && comment.author
  ? { ...comment, author: { ...comment.author, name: comment.promptRun.promptName } }
  : comment);

export function commentListQuery(page: string | null) {
  const queryKey = commentListKey(page);
  const url = listUrl(page === null ? {} : { page });
  return {
    queryKey,
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<CommentList> => {
      const previous = queryClient.getQueryData<CommentList>(queryKey);
      const response = await send(url, { signal, ...(previous?.etag ? { headers: { "If-None-Match": previous.etag } } : {}) });
      if (response.status === 304) {
        if (!previous?.etag) throw new Error(`${url} answered 304 to a request that sent no ETag`);
        return previous;
      }
      const { comments } = await readJson<{ comments: PageComment[] }>(response, { url });
      return { etag: response.headers.get("etag"), comments: named(comments) };
    },
  };
}

/**
 * One-shot listing across every page. Used by the toolbar's cross-page copy
 * actions, which need pages the provider has never loaded — deliberately not a
 * hook, so a copy never adds provider state.
 */
export async function fetchComments(filter: { page?: string; unresolved?: boolean } = {}): Promise<PageComment[]> {
  const { comments } = await requestJson<{ comments: PageComment[] }>(listUrl(filter));
  return named(comments);
}

/** Puts a comment the server just returned into a loaded list, ahead of the next poll. */
export function upsertComment(page: string | null, comment: PageComment) {
  queryClient.setQueryData<CommentList>(commentListKey(page), (list) =>
    list && { etag: null, comments: [...list.comments.filter((entry) => entry.id !== comment.id), comment] });
}
