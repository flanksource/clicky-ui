import { UiPaperPlaneRight, UiPlay, UiQueue } from "../../icons";
import type { PromptSubmitVariant } from "../chat/PromptInput";
import type { SessionChatCapabilities, SessionChatComposerProps } from "./SessionChatComposer";

/** How a message sent now reaches the session, mirroring the server's routing:
 *  a running turn is steered when the runtime supports it, otherwise the message
 *  is queued behind it; an idle session continues with a new turn. */
export function sessionSubmitVariant(
  status: SessionChatComposerProps["status"],
  capabilities: SessionChatCapabilities,
): PromptSubmitVariant {
  if (status === "running" && capabilities.steer) {
    return {
      kind: "steer",
      icon: UiPaperPlaneRight,
      variant: "secondary",
      description: "Steer: send into the turn that is running now",
    };
  }
  if (status === "running") {
    return {
      kind: "queue",
      icon: UiQueue,
      variant: "outline",
      description: "Queue: send as a follow-up after the current turn finishes",
    };
  }
  return {
    kind: "continue",
    icon: UiPlay,
    variant: "default",
    description: "Continue this session with a new turn",
  };
}
