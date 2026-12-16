import { Button } from "../../components/button";
import type { SessionChatQueuedMessage } from "../ai/SessionChatComposer";

export function QueuedMessages({
  messages,
  onSendNow,
  onRemove,
}: {
  messages: SessionChatQueuedMessage[];
  onSendNow?: ((id: string) => void) | undefined;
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
