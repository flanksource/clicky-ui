import { createContext } from "react";
/** What a host knows of an agent session; `href` is where the host opens it, which makes the session's chips links. */
export type AgentIdentityMetadata = { sessionName?: string; model?: string; provider?: string; effort?: string; href?: string };
export const AgentIdentityContext = createContext<Record<string, AgentIdentityMetadata>>({});
