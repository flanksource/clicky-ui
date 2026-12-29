import { QueryClient, QueryClientContext, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useContext, useState, type ReactNode } from "react";
import { ConnectionPicker, type ConnectionCreateRequest } from "../connections/ConnectionPicker";
import { ConnectionSignIn } from "../connections/ConnectionSignIn";
import { ErrorDetails } from "../data/diagnostics/ErrorDetails";
import { Modal } from "../overlay/Modal";
import { ErrorWrapper } from "./ErrorWrapper";
import { useConnectionApiBase, useConnectionCreateDialog } from "./form-connection-context";
import type { FieldControl, FieldOption } from "./json-schema-form-types";
import { comboboxAriaProps, toText } from "./json-schema-form-utils";
import type { FormSize } from "./json-schema-form-size";

// connectionTypes reads `x-connection-types` off a `format: "connection"`
// property: absent means any type, present must be a non-empty list of names.
function connectionTypes(field: FieldControl): string[] | undefined {
  const raw = field.schema["x-connection-types"];
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length === 0 || raw.some((type) => typeof type !== "string" || type === "")) {
    throw new Error(
      `${field.key}: x-connection-types must be a non-empty list of connection type names, got ${JSON.stringify(raw)}`,
    );
  }
  return raw as string[];
}

// ConnectionLookupControl is the picker for a `format: "connection"` lookup
// field: the lookup's options in a ConnectionPicker whose value is the
// `connection://` ref. When the form was given a `connectionApiBase` and the
// host supplied a create dialog, the menu ends with "New {type} connection…",
// which creates one and selects it; without a dialog the action is hidden. The
// dialog is the host's, supplied by ConnectionCreateDialogProvider: it renders
// the whole schema form with its Monaco YAML view, which this module must not
// import (statically or lazily) or every form's bundle carries Monaco.
//
// With a `connectionApiBase` the picked connection's login is shown beneath it,
// with a way to sign in again (ConnectionSignIn).
export function ConnectionLookupControl({
  field,
  fieldId,
  readOnly,
  size,
  options,
  loading,
  onSearch,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  size: FormSize;
  options: FieldOption[];
  loading: boolean;
  onSearch: (query: string) => void;
}) {
  const apiBase = useConnectionApiBase();
  const CreateDialog = useConnectionCreateDialog();
  const [creating, setCreating] = useState<ConnectionCreateRequest>();
  const types = connectionTypes(field);
  const canCreate = Boolean(apiBase && CreateDialog);
  const picked = toText(field.value);

  return (
    <>
      <ConnectionPicker
        id={fieldId}
        options={options}
        value={picked}
        onChange={(ref) => field.onChange(ref)}
        disabled={readOnly}
        size={size}
        loading={loading}
        onSearch={onSearch}
        {...(types ? { types } : {})}
        {...(canCreate ? { onCreate: setCreating } : {})}
        {...(field.nullable
          ? { clearable: true, clearLabel: `Clear ${field.label} to null`, onClear: () => field.onChange(null) }
          : {})}
        {...comboboxAriaProps(field, fieldId)}
      />
      {apiBase && picked && !readOnly ? <ConnectionSignIn apiBase={apiBase} connection={picked} /> : null}
      {creating && apiBase && CreateDialog ? (
        <CreateConnectionHost onClose={() => setCreating(undefined)}>
          <CreateDialog
            apiBase={apiBase}
            existing={options.map((option) => option.value)}
            {...(creating.type ? { type: creating.type } : {})}
            onClose={() => setCreating(undefined)}
            onCreated={(ref) => {
              field.onChange(ref);
              setCreating(undefined);
              onSearch("");
            }}
          />
        </CreateConnectionHost>
      ) : null}
    </>
  );
}

// CreateConnectionHost gives the create dialog what it needs in any host form:
// the host's react-query client, or one of its own when the host has none, and
// a boundary that shows a dialog failure as a closable error instead of
// unmounting the form around it.
function CreateConnectionHost({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const hostClient = useContext(QueryClientContext);
  const [ownClient] = useState(() => (hostClient ? undefined : new QueryClient()));
  const dialog = (
    <ErrorWrapper
      renderFallback={({ diagnostics }) => (
        <Modal open onClose={onClose} title="New connection failed" size="lg">
          <ErrorDetails diagnostics={diagnostics} title="The new connection form failed to load" announce />
        </Modal>
      )}
    >
      <Suspense fallback={null}>{children}</Suspense>
    </ErrorWrapper>
  );
  return ownClient ? <QueryClientProvider client={ownClient}>{dialog}</QueryClientProvider> : dialog;
}
