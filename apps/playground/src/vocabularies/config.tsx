import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CommentVocabularyItem } from "../../../../packages/ui/src/comments/comment-vocabulary";
import { VocabularyContext } from "./context";
import { createVocabularyPreviews, useVocabularyPreview, type PreviewJob } from "./previews";
import { VocabularyPreviewGenerator } from "./VocabularyPreviewGenerator";
import { vocabulariesQuery } from "./query";
import { queryClient, useQueryError } from "../query-client";
import { setVocabularyPages } from "../registry";

const JobsContext = createContext<PreviewJob[]>([]);
const POLL_MS = 5000;

export function VocabularyGenerationHost() {
  return <>{useContext(JobsContext).map(job => <VocabularyPreviewGenerator key={job.id} job={job} />)}</>;
}

function PreviewImage({ item }: { item: CommentVocabularyItem }) {
  const preview = useVocabularyPreview(item);
  if (preview.status === "generating") return <span role="status">Generating preview…</span>;
  if (preview.status === "failed") return <span className="text-xs text-muted-foreground">{preview.error}</span>;
  return <img alt={item.label} src={preview.image.image} width={preview.image.width} height={preview.image.height} className="max-h-full max-w-full object-contain" />;
}

export function VocabularyProvider({ children }: { children: ReactNode }) {
  const query = useQuery({ ...vocabulariesQuery, refetchInterval: POLL_MS }, queryClient);
  const snapshot = query.data ?? null;
  const error = useQueryError(query, "vocabularies");
  const [jobs, setJobs] = useState<PreviewJob[]>([]);
  const previews = useMemo(() => createVocabularyPreviews({ storage: () => localStorage, generate: (catalog, count) => new Promise((resolve, reject) => {
    const finish = () => setJobs(current => current.filter(job => job !== pending));
    const pending: PreviewJob = { id: crypto.randomUUID(), catalog, count, resolve: images => { finish(); resolve(images); }, reject: error => { finish(); reject(error); } };
    setJobs(current => [...current, pending]);
  }) }), []);
  const version = useSyncExternalStore(previews.subscribe, previews.getVersion, previews.getVersion);
  const failures = useMemo(() => previews.failures(), [previews, version]);
  // A retry while a read is out waits for it rather than starting another.
  const retry = useCallback(() => void queryClient.refetchQueries({ queryKey: vocabulariesQuery.queryKey }, { cancelRefetch: false }), []);
  useEffect(() => { if (snapshot) { previews.configure(snapshot); setVocabularyPages(snapshot.catalogs); } }, [snapshot, previews]);
  const vocabulary = useMemo(() => snapshot ? { items: snapshot.items, renderPreview: (item: CommentVocabularyItem) => <PreviewImage item={item} /> } : undefined, [snapshot]);
  // A later failed poll keeps the last good vocabulary; `error` says it may be out of date.
  const value = useMemo(() => ({ vocabulary, snapshot, error, retry, previews, failures }), [vocabulary, snapshot, error, retry, previews, failures]);
  return <VocabularyContext.Provider value={value}><JobsContext.Provider value={jobs}>{children}</JobsContext.Provider></VocabularyContext.Provider>;
}
