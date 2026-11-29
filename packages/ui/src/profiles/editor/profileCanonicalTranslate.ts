import { defaultParamValues } from "../elasticsearch/esQueryBuilderForm";
import type { EsSearch } from "../elasticsearch/esQueryBuilderModel";
import { profileApiPath } from "../profileApi";
import type { ProfileWizardDraft } from "../wizard/profileWizardModel";

export type Translation = {
  search: EsSearch;
  native: unknown;
  layout: { fields: Record<string, { type?: string }> };
};

export async function translate(
  draft: ProfileWizardDraft,
  {
    direction,
    signal,
    layoutOnly = false,
  }: {
    direction: "source" | "canonical";
    signal?: AbortSignal;
    layoutOnly?: boolean;
  },
): Promise<Translation> {
  const response = await fetch(profileApiPath("profile/sample/query"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      profile: {
        profile: draft.profile,
        provider: draft.provider,
        search: draft.search,
        spans: draft.spans,
        params: draft.params,
      },
      direction,
      params: defaultParamValues(draft.params),
      ...(layoutOnly
        ? { query: {} }
        : direction === "canonical" && draft.query
          ? { query: JSON.parse(draft.query) }
          : {}),
    }),
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<Translation>;
}

/**
 * The draft with its native query replaced by the canonical conditions the
 * server translates it to. The provider keeps every option but `search`: the
 * conditions now live on the profile, which is the one place a profile holds
 * them.
 */
export async function convertToCanonical(
  draft: ProfileWizardDraft,
): Promise<ProfileWizardDraft> {
  const result = await translate(draft, { direction: "canonical" });
  const options = { ...draft.provider?.options };
  delete options.search;
  return {
    ...draft,
    query: "",
    search: result.search,
    provider: { ...draft.provider, options },
  };
}
