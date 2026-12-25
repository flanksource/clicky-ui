import { createHash } from "node:crypto";
import { isAbsolute, relative, resolve } from "node:path";
import type { LinterResult } from "../../../packages/ui/src/data/lint/types";
import { createRootComment, type CommentCreatedEvent } from "./comments-server";
import { readAll } from "./comments-store";
import type { PromptAssociation } from "./prompt-associations";
import { promptResultComment } from "./prompt-result";
import { RepositoryDocuments } from "./repository-documents";
import { LaunchHttpError, type LaunchSnapshot } from "./launch-client";

function reviewFile(root: string, file: string, workDir = root): string {
  const path = relative(root, isAbsolute(file) ? file : resolve(workDir, file)).replaceAll("\\", "/");
  if (!path || path === ".." || path.startsWith("../") || !/\.(md|mdx|markdown)$/i.test(path))
    throw new LaunchHttpError(422, `Lint finding is outside the Markdown review: ${file}`);
  return path;
}

/** The same result of the same run is one root, even when two reconciles store it at once. */
function resultRequestId(runId: string, page: string, anchor: string): string {
  return `playground-prompt:${createHash("sha256").update(JSON.stringify([runId, page, anchor])).digest("hex")}`;
}

export async function persistPromptResult({
  dir,
  entry,
  snapshot,
  request,
}: {
  dir: string;
  entry: PromptAssociation;
  snapshot: LaunchSnapshot;
  request: {
    element: Record<string, unknown>;
    spec: { model: string; effort?: unknown };
  };
}) {
  const notifications: CommentCreatedEvent[] = [];
  const results: LinterResult[] = (snapshot.lint ?? []).map((lint) => ({
    ...lint,
    linter: lint.linter ?? entry.promptName,
  }));
  const failure =
    snapshot.error ?? results.find((result) => !result.success)?.error;
  const violations = results.flatMap((result) => result.violations ?? []);
  const sessionId = results.find((result) => result.session_id)?.session_id;
  const folder = entry.page.startsWith("folder:")
    ? new RepositoryDocuments(dir).document(entry.page)
    : undefined;
  const entryFiles = new Set(entry.files);
  const groups = new Map<string, typeof violations>();
  for (const lint of results) {
    for (const item of lint.violations ?? []) {
      if (folder && !item.file)
        throw new LaunchHttpError(422, "Folder lint finding requires a file");
      const file =
        folder && item.file
          ? reviewFile(folder.repository.root, item.file, lint.work_dir)
          : undefined;
      if (file && !entryFiles.has(file))
        throw new LaunchHttpError(
          422,
          `Lint finding names a file outside this folder run: ${file}`,
        );
      const page = file
        ? `document:${folder!.repository.id}/${file}`
        : entry.page;
      groups.set(page, [...(groups.get(page) ?? []), item]);
    }
  }
  for (const [page, findings] of groups) {
    const result = promptResultComment(entry.promptName, {
      success: true,
      structuredOutput: { violations: findings },
    });
    if (result.kind !== "comment") continue;
    const existing = ((await readAll(dir))[page] ?? []).find(
      (comment) =>
        comment.promptRun?.runId === entry.runId &&
        comment.anchor === entry.anchor,
    );
    const { kind: _kind, ...fields } = result;
    const comment =
      existing ??
      (await createRootComment(dir, {
        ...fields,
        page,
        anchor: entry.anchor,
        requestId: resultRequestId(entry.runId, page, entry.anchor),
        author: {
          name: entry.promptName,
          kind: "agent",
          model: request.spec.model,
          ...(typeof request.spec.effort === "string" ? { effort: request.spec.effort } : {}),
          ...(sessionId ? { sessionId } : {}),
          via: `prompt:${entry.promptName}`,
        },
        element: folder
          ? {
              ...request.element,
              source: `${folder.repository.root}/${page.slice(`document:${folder.repository.id}/`.length)}`,
            }
          : request.element,
        promptRun: {
          promptId: entry.promptId,
          promptName: entry.promptName,
          runId: entry.runId,
          ...(sessionId ? { sessionId } : {}),
        },
      })).comment;
    entry.commentId ??= comment.id;
    if (!entry.callbackSent)
      notifications.push({
        page,
        comment,
        origin: entry.origin,
        requestedBy: entry.requestedBy,
      });
  }
  entry.state = failure ? "failed" : violations.length ? "done" : "empty";
  if (failure) entry.error = failure;
  entry.callbackSent = true;
  return notifications;
}
