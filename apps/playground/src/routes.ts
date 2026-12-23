/**
 * Every `/__playground` path the dev and production servers answer, shared by
 * the server plugins and the browser client. Dependency-free: plugins load it
 * in Node.
 */
export const PLAYGROUND_PREFIX = "/__playground";

export const AGENT_PROXY_ROUTE = "/__playground/agent-runs";
export const AGENT_SESSIONS_ROUTE = "/__playground/agent-sessions";
export const BLAME_ROUTE = "/__playground/blame";
export const BOOKMARKLET_ROUTE = "/__playground/bookmarklet.js";
export const COMMENTS_ROUTE = "/__playground/comments";
export const CONNECTIONS_ROUTE = "/__playground/connections";
export const DOCUMENTS_ROUTE = "/__playground/documents";
export const EXPORTS_ROUTE = "/__playground/exports";
export const EXTERNAL_PAGES_ROUTE = "/__playground/external-pages";
export const GAVEL_ROUTE = "/__playground/gavel";
export const NAVIGATION_ROUTE = "/__playground/navigation";
export const PAGE_ACTIVITY_ROUTE = "/__playground/page-activity";
export const PROMPTS_ROUTE = "/__playground/prompts";
export const PROMPT_RUNS_ROUTE = "/__playground/prompt-runs";
export const RUNTIME_PRESETS_ROUTE = "/__playground/runtime-profiles/presets/resolve";
export const RUNTIME_PROFILES_MODELS_ROUTE = "/__playground/runtime-profiles/models";
export const RUNTIME_PROFILES_PERMISSIONS_ROUTE = "/__playground/runtime-profiles/permissions";
export const RUNTIME_PROFILES_ROUTE = "/__playground/runtime-profiles/resolve";
export const RUNTIME_PROFILES_RUNTIMES_ROUTE = "/__playground/runtime-profiles/runtimes";
export const SOURCES_ROUTE = "/__playground/sources";
export const SVG_PREVIEW_ROUTE = "/__playground/svg-preview";
export const VISUAL_EDITS_ROUTE = "/__playground/visual-edits";
export const VOCABULARIES_ROUTE = "/__playground/vocabularies";
/** Where the dev server serves vocabulary modules, as `<prefix><index>/<path>`. */
export const VOCABULARY_SOURCE_ROUTE = "/__playground/vocabulary-source/";
export const WORKSPACE_FILES_ROUTE = "/__playground/workspace-files";

// Production (browser-mode) server only.
export const BROWSER_COMPATIBILITY_ROUTE = "/__playground/browser-compatibility";
export const BROWSER_FILES_ROUTE = "/__playground/browser-files";
export const BROWSER_PAGE_ROUTE = "/__playground/browser-page";
export const BROWSER_PROJECT_ROUTE = "/__playground/browser-project";
export const CHANGES_ROUTE = "/__playground/changes";
export const DIST_ROUTE = "/__playground/dist/";
export const PAGE_LINKS_ROUTE = "/__playground/page-links/";
export const RUNTIME_DEPENDENCIES_ROUTE = "/__playground/runtime-dependencies";
export const SOURCE_ROOTS_ROUTE = "/__playground/source-roots/";
