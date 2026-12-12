import { createContext, createElement, useContext, type ComponentType, type ReactNode } from "react";
import type { CreateConnectionDialogProps } from "../connections/CreateConnectionDialog";

// FormConnectionContext carries the connections service base (`connectionApiBase`
// on JsonSchemaForm) down to the connection picker rendered deep inside the
// form. Like the lookup fetcher, JsonSchemaForm always installs it — with
// `undefined` when the host gave none — so a form never inherits an outer one.
export const FormConnectionContext = createContext<string | undefined>(undefined);

/** The connections service base the surrounding form was given, if any. */
export function useConnectionApiBase(): string | undefined {
  return useContext(FormConnectionContext);
}

const ConnectionCreateDialogContext = createContext<ComponentType<CreateConnectionDialogProps> | null>(null);

/**
 * Supplies the dialog a `format: "connection"` field opens from its
 * "New connection…" action when the form has a `connectionApiBase`; without a
 * provider the action is hidden. Pass
 * `CreateConnectionDialog` from `@flanksource/clicky-ui/connections`: it renders
 * the whole schema form, whose YAML view is Monaco, so this entry never imports it.
 */
export function ConnectionCreateDialogProvider({
  dialog,
  children,
}: {
  dialog: ComponentType<CreateConnectionDialogProps>;
  children: ReactNode;
}) {
  return createElement(ConnectionCreateDialogContext.Provider, { value: dialog }, children);
}

/** The create dialog the nearest provider supplies, or null when the host did not opt in. */
export function useConnectionCreateDialog(): ComponentType<CreateConnectionDialogProps> | null {
  return useContext(ConnectionCreateDialogContext);
}
