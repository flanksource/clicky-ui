import { Button } from "../../components/button";
import type { SessionChatQueuedMessage } from "../ai/SessionChatComposer";

export function QueuedMessages({
  messages,
  onSendNow,
  onInterrupt,
  onRemove,
}: {
  messages: SessionChatQueuedMessage[];
  onSendNow?: ((id: string) => void) | undefined;
  /** Stops the running turn, for queued messages it cannot take mid-turn. */
  onInterrupt?: (() => void) | undefined;
  onRemove?: ((id: string) => void) | undefined;
}) {
  if (!messages.length) return null;
  return (
    <div
      className="mb-density-2 flex flex-wrap items-center gap-density-1"
      aria-label="Queued messages"
      aria-live="polite"
    >
      {messages.map((message, index) => (
        <div
          key={message.messageId}
          className="flex max-w-full items-center gap-1 rounded-full border border-border bg-muted px-density-2 py-1 text-xs text-muted-foreground"
        >
          <span className="truncate" title={message.text}>
            Queued: {message.text}
          </span>
          {onSendNow && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              title="Guide the running turn without stopping it"
              onClick={() => onSendNow(message.messageId)}
            >
              Send now
            </Button>
          )}
          {!onSendNow && onInterrupt && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              title="The running turn cannot take this message; stop it so this message is sent next"
              onClick={onInterrupt}
            >
              Interrupt
            </Button>
          )}
          {onRemove && (
            <button
              type="button"
              aria-label={`Remove queued message ${index + 1}`}
              onClick={() => onRemove(message.messageId)}
            >
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
