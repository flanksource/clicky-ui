import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { UiCheck, UiClose, UiUpload, UiWarningCircle } from "../icons";
import { cn } from "../lib/utils";
import { Button } from "./button";
import { formatFileSize, validateFile } from "./file-dropzone-model";
import { IconButton } from "./IconButton";

/** What the host's `upload` receives next to the file. */
export type FileUploadContext = {
  /** Reports progress as a fraction from 0 to 1 (values outside are clamped). */
  onProgress: (fraction: number) => void;
  /** Aborted when the user cancels or removes the file, or the dropzone unmounts. */
  signal: AbortSignal;
};

export type FileDropzoneProps<TResult = unknown> = {
  /**
   * Uploads one file. Reject to fail it (the message is shown and the file can be retried);
   * honour `signal` so Cancel stops the request.
   */
  upload: (file: File, context: FileUploadContext) => Promise<TResult>;
  /** Called once per file whose upload resolved. */
  onUploaded?: (file: File, result: TResult) => void;
  /** `<input accept>` syntax: comma-separated `.ext`, `type/sub` and `type/*`. Others are rejected before upload. */
  accept?: string;
  /** Largest allowed file, in bytes. Larger files are rejected before upload. */
  maxSize?: number;
  /** Several files at once (default). When false, a new selection replaces the current file. */
  multiple?: boolean;
  disabled?: boolean;
  /** Prompt inside the drop target. */
  label?: ReactNode;
  className?: string;
};

type ItemStatus = "uploading" | "uploaded" | "failed" | "cancelled" | "rejected";
type Item = { id: string; file: File; status: ItemStatus; progress: number; error?: string };

const STATUS_TEXT: Partial<Record<ItemStatus, string>> = { uploaded: "Uploaded", cancelled: "Cancelled" };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function acceptedHint({ accept, maxSize }: Pick<FileDropzoneProps, "accept" | "maxSize">): string | null {
  const parts = [
    accept ? `Accepted: ${accept.split(",").map((token) => token.trim()).join(", ")}` : null,
    maxSize !== undefined ? `Max ${formatFileSize(maxSize)} per file` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * Drag-and-drop or click-to-browse file picker that also runs the uploads: per-file progress,
 * cancel, success and error results, and a retry that touches failed files only. Files are checked
 * against `accept` and `maxSize` before `upload` is called.
 */
export function FileDropzone<TResult = unknown>({
  upload,
  onUploaded,
  accept,
  maxSize,
  multiple = true,
  disabled = false,
  label = "Drag files here or click to browse",
  className,
}: FileDropzoneProps<TResult>) {
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const controllers = useRef(new Map<string, AbortController>());
  const nextId = useRef(0);
  const hint = acceptedHint({ ...(accept ? { accept } : {}), ...(maxSize !== undefined ? { maxSize } : {}) });
  const failedCount = items.filter((item) => item.status === "failed").length;

  useEffect(() => {
    const live = controllers.current;
    return () => {
      for (const controller of live.values()) controller.abort();
      live.clear();
    };
  }, []);

  const patch = (id: string, change: Partial<Omit<Item, "id" | "file">>) =>
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...change } : item)));

  function startUpload(id: string, file: File) {
    const controller = new AbortController();
    controllers.current.set(id, controller);
    const current = () => controllers.current.get(id) === controller;
    patch(id, { status: "uploading", progress: 0 });
    upload(file, {
      signal: controller.signal,
      onProgress: (fraction) => {
        if (current()) patch(id, { progress: clamp01(fraction) });
      },
    }).then(
      (result) => {
        if (!current()) return;
        controllers.current.delete(id);
        patch(id, { status: "uploaded", progress: 1 });
        onUploaded?.(file, result);
      },
      (error: unknown) => {
        if (!current()) return;
        controllers.current.delete(id);
        patch(id, { status: "failed", error: error instanceof Error ? error.message : String(error) });
      },
    );
  }

  function stopUpload(id: string) {
    controllers.current.get(id)?.abort();
    controllers.current.delete(id);
  }

  function addFiles(files: File[]) {
    if (disabled || files.length === 0) return;
    if (!multiple) for (const item of items) stopUpload(item.id);
    const added = files.map((file, index): Item => {
      const id = `file-${nextId.current++}`;
      const error = !multiple && index > 0 ? `${file.name}: Only one file can be uploaded` : validateFile(file, { ...(accept ? { accept } : {}), ...(maxSize !== undefined ? { maxSize } : {}) });
      return error ? { id, file, status: "rejected", progress: 0, error } : { id, file, status: "uploading", progress: 0 };
    });
    setItems((current) => (multiple ? [...current, ...added] : added));
    for (const item of added) if (item.status === "uploading") startUpload(item.id, item.file);
  }

  function cancel(id: string) {
    stopUpload(id);
    patch(id, { status: "cancelled" });
  }

  function remove(id: string) {
    stopUpload(id);
    setItems((current) => current.filter((item) => item.id !== id));
  }

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  }

  function onZoneKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    inputRef.current?.click();
  }

  return (
    <div data-slot="file-dropzone" className={cn("space-y-density-3", className)}>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        data-dragging={dragging}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={onZoneKeyDown}
        onDragEnter={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-density-1 rounded-md border border-dashed border-input px-density-4 py-density-6 text-center text-sm text-muted-foreground transition-colors",
          "hover:border-primary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/5 data-[dragging=true]:text-foreground",
          "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
        )}
      >
        <UiUpload className="text-lg" aria-hidden />
        <span>{label}</span>
        {hint && <span className="text-xs">{hint}</span>}
      </div>
      <input
        ref={inputRef}
        type="file"
        hidden
        tabIndex={-1}
        disabled={disabled}
        multiple={multiple}
        {...(accept ? { accept } : {})}
        onChange={onPick}
      />
      {items.length > 0 && (
        <>
          {failedCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => items.filter((item) => item.status === "failed").forEach((item) => startUpload(item.id, item.file))}
            >
              Retry failed ({failedCount})
            </Button>
          )}
          <ul className="space-y-density-2">
            {items.map((item) => (
              <FileRow key={item.id} item={item} onCancel={cancel} onRetry={(row) => startUpload(row.id, row.file)} onRemove={remove} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function FileRow({
  item,
  onCancel,
  onRetry,
  onRemove,
}: {
  item: Item;
  onCancel: (id: string) => void;
  onRetry: (item: Item) => void;
  onRemove: (id: string) => void;
}) {
  const percent = Math.round(item.progress * 100);
  const failed = item.status === "failed" || item.status === "rejected";
  return (
    <li data-status={item.status} className="space-y-density-1 rounded-md border border-border px-density-3 py-density-2 text-sm">
      <div className="flex items-center gap-density-2">
        <span className="min-w-0 flex-1 truncate font-medium">{item.file.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{formatFileSize(item.file.size)}</span>
        {item.status === "uploaded" && <UiCheck className="shrink-0 text-primary" aria-hidden />}
        {failed && <UiWarningCircle className="shrink-0 text-destructive" aria-hidden />}
        {STATUS_TEXT[item.status] && <span className="shrink-0 text-xs text-muted-foreground">{STATUS_TEXT[item.status]}</span>}
        {item.status === "uploading" && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onCancel(item.id)}>
            Cancel
          </Button>
        )}
        {(item.status === "failed" || item.status === "cancelled") && (
          <Button type="button" variant="ghost" size="sm" onClick={() => onRetry(item)}>
            Retry
          </Button>
        )}
        {item.status !== "uploading" && (
          <IconButton icon={UiClose} label={`Remove ${item.file.name}`} onClick={() => onRemove(item.id)} />
        )}
      </div>
      {item.status === "uploading" && (
        <div
          role="progressbar"
          aria-label={`Uploading ${item.file.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-1 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
        </div>
      )}
      {failed && item.error && (
        <p role="alert" className="text-xs text-destructive">
          {item.error}
        </p>
      )}
    </li>
  );
}
