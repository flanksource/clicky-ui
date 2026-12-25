import { COMMENTS_ROUTE } from "../src/routes";
import { project as projectNative, type NativeComment, type StoredComment } from "../../../packages/ui/src/comments-gavel-model";

export {
  bodyFor,
  commentActor,
  contentFor,
  localUser,
  type Action,
  type Actor,
  type Content,
  type NativeComment,
  type Target,
} from "../../../packages/ui/src/comments-gavel-model";

/** The playground proxies gavel's attachments under its own comments route. */
export function project(c: NativeComment): StoredComment[] {
  return projectNative(c, { attachmentUrl: (commentId, attachmentId) => `${COMMENTS_ROUTE}/${commentId}/attachments/${attachmentId}` });
}
