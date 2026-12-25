import {
  COMMENT_RATINGS,
  COMMENT_STATUSES,
  UNRESOLVED_STATUSES,
} from "./comments-store";
import { COMMENTS_ROUTE, EXTERNAL_PAGES_ROUTE } from "../src/routes";

/**
 * Machine-readable descriptions of the comment endpoints, served from
 * `GET /__playground/comments/schema` so a model can discover the API instead
 * of being told about it in a prompt.
 *
 * The shape mirrors the library's `ToolMeta` (`data/chat/types.ts`) and the
 * MCP-style annotations `clickyOperationsToTools.ts` emits, but is re-declared
 * structurally for the same reason `StoredComment` is: this module is loaded by
 * Vite's config bundler, where the package aliases do not apply.
 */
export type JsonProperty = {
  type: "string" | "number" | "boolean" | "object";
  description: string;
  minimum?: number;
  enum?: string[];
  default?: string | boolean;
  writeOnly?: boolean;
  properties?: Record<string, JsonProperty>;
  required?: string[];
  additionalProperties?: false;
};

export type CommentToolInputSchema = {
  type: "object";
  properties: Record<string, JsonProperty>;
  required?: string[];
  additionalProperties: false;
};

export type CommentToolAnnotations = {
  readOnlyHint?: boolean;
  idempotentHint?: boolean;
  destructiveHint?: boolean;
};

export type CommentTool = {
  name: string;
  label: string;
  description: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  /** Absolute request path; `{id}` is a comment id. */
  path: string;
  annotations: CommentToolAnnotations;
  inputSchema: CommentToolInputSchema;
};

const BASE = COMMENTS_ROUTE;

const STATUS_VALUES = [...COMMENT_STATUSES];

const AUTHOR: JsonProperty = {
  type: "object",
  description:
    'Who is writing. Agents should identify themselves, e.g. {"name":"Claude","kind":"agent"}. When posting another agent\'s review, name that agent and set via to yourself, e.g. {"name":"gpt-6.1-sol","kind":"agent","via":"Claude","sessionId":"…","cost":0.42}.',
  properties: {
    name: { type: "string", description: "Display name shown on the comment." },
    kind: {
      type: "string",
      description: "Renders an agent glyph instead of a user avatar.",
      enum: ["user", "agent"],
    },
    via: {
      type: "string",
      description: "The agent that posted on name's behalf, when another agent produced the text.",
    },
    sessionId: {
      type: "string",
      description: "Session ID of the agent run that produced the text.",
    },
    cost: {
      type: "number",
      description: "AI response cost in USD for producing the text.",
      minimum: 0,
    },
  },
  required: ["name"],
};

const BODY: JsonProperty = {
  type: "string",
  description:
    "Comment text. Markdown is rendered. May be empty for a rating or approval.",
};

const ID: JsonProperty = {
  type: "string",
  description: "Comment id, as returned by list_comments.",
};

const RATING: JsonProperty = {
  type: "string",
  description: "Optional positive or negative review signal.",
  enum: [...COMMENT_RATINGS],
};

const ELEMENT: JsonProperty = {
  type: "object",
  description:
    "Captured component path and HTML. Required for every new root, including page-level comments. Screenshot capture is optional.",
  properties: {
    pageUrl: {
      type: "string",
      description:
        "Original HTTP(S) or file document URL for an external-page capture.",
    },
    componentName: {
      type: "string",
      description: "Nearest React component display name, when available.",
    },
    source: {
      type: "string",
      description:
        "React component stack, direct source location, or document URL for a DOM capture.",
    },
    html: {
      type: "string",
      description: "Raw outerHTML, capped at four kilobytes.",
    },
    screenshot: {
      type: "object",
      description:
        'Screenshot attempt. Use status "captured" with a PNG dataUrl, or status "unavailable" with a reason.',
      properties: {
        status: {
          type: "string",
          description: "Whether the browser captured a PNG.",
          enum: ["captured", "unavailable"],
        },
        dataUrl: {
          type: "string",
          description: "Base64 data:image/png URL when captured.",
        },
        reason: {
          type: "string",
          description: "Why capture was unavailable.",
          enum: ["unsupported", "cancelled", "failed"],
        },
      },
      required: ["status"],
      additionalProperties: false,
    },
  },
  required: ["source", "html"],
  additionalProperties: false,
};

export const COMMENT_TOOLS: CommentTool[] = [
  {
    name: "comment_activity",
    label: "Comment activity",
    description: "Per-page feedback timestamps, root counts and pending assignees without comment bodies or captures.",
    method: "GET",
    path: `${BASE}/activity`,
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_comments",
    label: "List comments",
    description:
      "List playground feedback across every artifact page. New roots carry captured component/source and HTML, with optional screenshot context. Replies carry parentId and no status. A root being worked on carries assignee, acknowledgedBy and acknowledgedAt.",
    method: "GET",
    path: BASE,
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        page: {
          type: "string",
          description:
            "Restrict to an artifact slug or registered external:<uuid> comment-set key.",
        },
        status: {
          type: "string",
          description:
            "Restrict to these statuses (repeat or comma-separate). Matches thread roots; replies come along.",
          enum: STATUS_VALUES,
        },
        unresolved: {
          type: "boolean",
          description: `Shorthand for status=${UNRESOLVED_STATUSES.join(",")} — everything still needing work.`,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "create_comment",
    label: "Create comment",
    description:
      "Start a new comment thread or rating on a page. Supply body, rating, or both, plus capture context for the element or whole page. The server assigns id and createdAt and persists captured PNG data separately.",
    method: "POST",
    path: BASE,
    annotations: {},
    inputSchema: {
      type: "object",
      properties: {
        page: {
          type: "string",
          description:
            "Artifact slug or registered external:<uuid> key. External captures must include their associated element.pageUrl.",
        },
        body: BODY,
        rating: RATING,
        reviewDecision: {
          type: "string",
          enum: ["approved", "rejected", "revision_requested"],
          description:
            "Human review decision for an element with data-review-id. Rejection and revision require body text.",
        },
        expectedSource: {type:"string",writeOnly:true,description:"Current source returned by /__playground/sources; required for a review decision. A changed source returns 409."},
        author: AUTHOR,
        anchor: {
          type: "string",
          description:
            "CSS path to the element this note is about. Omit for a page-level note.",
        },
        element: ELEMENT,
      },
      required: ["page", "author", "element"],
      additionalProperties: false,
    },
  },
  {
    name: "reply_to_comment",
    label: "Reply to comment",
    description:
      "Reply in an existing thread. The page and anchor are inherited from the thread root, so answering a comment needs nothing but its id.",
    method: "POST",
    path: `${BASE}/{id}/replies`,
    annotations: {},
    inputSchema: {
      type: "object",
      properties: { id: ID, body: BODY, author: AUTHOR },
      required: ["id", "body", "author"],
      additionalProperties: false,
    },
  },
  {
    name: "acknowledge_comment",
    label: "Acknowledge comment",
    description:
      "Claim an open thread before starting work on it: it moves to in_progress and you become its assignee, so a human can see it is being handled. Acknowledge, implement, reply, then resolve. Repeating the call as the same assignee changes nothing; a thread another agent holds, or one that is already resolved or closed, is refused with 409. A human may take any thread over.",
    method: "POST",
    path: `${BASE}/{id}/acknowledge`,
    annotations: { idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: { id: ID, author: AUTHOR },
      required: ["id", "author"],
      additionalProperties: false,
    },
  },
  {
    name: "resolve_comment",
    label: "Resolve comment",
    description:
      "Mark a thread as dealt with. Use this once the feedback has been acted on so it drops out of the unresolved listing.",
    method: "POST",
    path: `${BASE}/{id}/resolve`,
    annotations: { idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        id: ID,
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "update_comment",
    label: "Update comment",
    description:
      "Edit a comment's text or rating. Status changes use their own operations: acknowledge_comment to start work and resolve_comment to finish it; closing, reopening and assigning are human review actions.",
    method: "PATCH",
    path: `${BASE}/{id}`,
    annotations: { idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        id: ID,
        body: BODY,
        rating: RATING,
      },
      required: ["id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_external_pages",
    label: "List external pages",
    description:
      "List bookmarklet comment sets. With url, return its remembered association and compatible sets for the same origin, path and URL fragment.",
    method: "GET",
    path: EXTERNAL_PAGES_ROUTE,
    annotations: { readOnlyHint: true, idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description:
            "Optional HTTP(S) or file document URL to resolve, including query parameters and URL fragment.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "associate_external_page",
    label: "Associate external page",
    description:
      "Create a comment set for a URL, or associate a new query variant with mergeInto. Reuse an exact association when present; otherwise associate the first existing set with the same origin, path and fragment.",
    method: "POST",
    path: EXTERNAL_PAGES_ROUTE,
    annotations: { idempotentHint: true },
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description:
            "HTTP(S) or file document URL without embedded credentials.",
        },
        title: {
          type: "string",
          description: "Human-readable document title.",
        },
        mergeInto: {
          type: "string",
          description:
            "Existing external:<uuid> key for the same origin, path and URL fragment; omit to create a new set.",
        },
      },
      required: ["url", "title"],
      additionalProperties: false,
    },
  },
  {
    name: "delete_comment",
    label: "Delete comment",
    description:
      "Permanently remove a comment. Deleting a thread root also deletes every reply beneath it. Prefer resolve_comment for feedback that has been addressed.",
    method: "DELETE",
    path: `${BASE}/{id}`,
    annotations: { idempotentHint: true, destructiveHint: true },
    inputSchema: {
      type: "object",
      properties: { id: ID },
      required: ["id"],
      additionalProperties: false,
    },
  },
];
