import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useLatest } from "../hooks/use-latest";
import { Properties } from "../data/Properties";
import { cn } from "../lib/utils";
import { IconButton } from "./IconButton";
import { UiCheck, UiClose } from "../icons";
import { controlHeightClass } from "./json-schema-form-size";
import { propertyRowClass } from "./json-schema-form-properties-size";
import { PropertyActionsContext } from "./json-schema-form-property-actions-context";
import { FieldErrorText } from "./json-schema-form-error-display";
import { fieldAriaProps, fieldErrorId } from "./json-schema-form-utils";
import type { FieldControl, RenderContext } from "./json-schema-form-types";
import type { JsonSchemaFormError } from "./json-schema-form-error-types";
import {
  propertyDraftValue,
  propertyValuesEqual,
  updatePropertyDraft,
} from "./json-schema-form-property-draft";

const PropertyFocusContext = createContext<
  ((focus: () => void) => void) | undefined
>(undefined);

export function PropertyFocusBoundary({ children }: { children: ReactNode }) {
  const pending = useRef<(() => void) | undefined>(undefined);
  const [revision, setRevision] = useState(0);
  const schedule = useCallback((focus: () => void) => {
    pending.current = focus;
    setRevision((current) => current + 1);
  }, []);
  useLayoutEffect(() => {
    const focus = pending.current;
    pending.current = undefined;
    focus?.();
  }, [revision]);
  return (
    <PropertyFocusContext.Provider value={schedule}>
      {children}
    </PropertyFocusContext.Provider>
  );
}

export function PropertyValueEditor({
  field,
  fieldId,
  ctx,
  renderEditor,
  renderPreview,
  actionsPlacement = "inline",
}: {
  field: FieldControl;
  fieldId: string;
  ctx: RenderContext;
  renderEditor: (field: FieldControl, ctx: RenderContext) => ReactNode;
  // Takes the field so a parked edit can be previewed through the same
  // post-extension pipeline as the saved value, rather than the saved value
  // being baked into a node the editor cannot re-render.
  renderPreview: (field: FieldControl) => ReactNode;
  actionsPlacement?: "inline" | "row";
}) {
  const actionsTarget = useContext(PropertyActionsContext);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(field.value);
  const [rootDraft, setRootDraft] = useState<Record<string, unknown>>();
  const { editor, trigger, restoringFocus, advanceFocus } =
    usePropertyEditorFocus(editing);
  const focusWithin = useRef(false);
  const readOnly = Boolean(ctx.readOnly || field.readOnly);
  const dirty = rootDraft
    ? !propertyValuesEqual(rootDraft, ctx.rootValue)
    : !propertyValuesEqual(draft, field.value);
  // A draft that outlived its editor. Leaving a field is not a decision to
  // discard the answer, so the row shows the pending value read-only and keeps
  // offering the check and cancel. autoSave commits on the way out instead, so
  // nothing is ever left parked.
  const pending = !editing && dirty && !readOnly && !ctx.autoSave;
  // accept() can run from the blur timeout, a tick after the render that
  // installed it — and NumberControl coerces its text through onChange (which
  // here is setDraft) during that same blur. Committing the closed-over draft
  // would save the pre-coercion value, so the commit reads the latest.
  const latest = useLatest({ draft, rootDraft, dirty });

  // Three ways out of the editor, differing in what happens to the draft:
  // revert throws it away, park keeps it on the row unsaved, accept commits it.
  const revert = ({ restoreFocus }: { restoreFocus: boolean }) => {
    setDraft(field.value);
    setRootDraft(undefined);
    restoringFocus.current = restoreFocus;
    setEditing(false);
  };
  const park = () => {
    restoringFocus.current = false;
    setEditing(false);
  };
  const accept = ({ restoreFocus }: { restoreFocus: boolean }) => {
    const { draft: value, rootDraft: root } = latest.current;
    if (root) ctx.onRootChange?.(root);
    else field.onChange(value);
    restoringFocus.current = restoreFocus;
    setEditing(false);
  };
  const start = () => {
    // Re-opening a parked row must find the draft it parked, not the value the
    // draft was meant to replace.
    if (!pending) {
      setDraft(field.value);
      setRootDraft(undefined);
    }
    setEditing(true);
  };
  const acceptAndAdvance = () => {
    advanceFocus();
    accept({ restoreFocus: true });
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    )
      return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      revert({ restoreFocus: true });
    } else if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !(
        event.target instanceof Element &&
        event.target.closest("button, [role=button], a")
      )
    ) {
      event.preventDefault();
      event.stopPropagation();
      acceptAndAdvance();
    }
  };
  // Offered while editing a changed value and while that change sits parked, so
  // the same pair confirms an edit whether or not the field still has focus.
  const actions =
    dirty && !readOnly && !ctx.autoSave ? (
      <>
        <IconButton
          icon={UiCheck}
          label={`Save ${field.label}`}
          className={cn(
            "w-6 text-[var(--clicky-success)] hover:text-[var(--clicky-success-700)]",
            controlHeightClass[ctx.size],
          )}
          onClick={() => accept({ restoreFocus: true })}
        />
        <IconButton
          icon={UiClose}
          label={`Cancel editing ${field.label}`}
          className={cn(
            "w-6 text-destructive hover:text-destructive",
            controlHeightClass[ctx.size],
          )}
          onClick={() => revert({ restoreFocus: true })}
        />
      </>
    ) : null;
  const placedActions =
    actionsPlacement === "row"
      ? actionsTarget && createPortal(actions, actionsTarget)
      : actions;
  if (editing) {
    return (
      <div
        ref={editor}
        data-property-editor={readOnly ? undefined : fieldId}
        className="flex min-w-0 items-start gap-1"
        onFocusCapture={() => {
          focusWithin.current = true;
        }}
        onBlurCapture={() => {
          focusWithin.current = false;
          setTimeout(() => {
            if (!focusWithin.current && editor.current?.isConnected) {
              if (ctx.autoSave && latest.current.dirty)
                accept({ restoreFocus: false });
              else park();
            }
          }, 0);
        }}
        onKeyDown={handleKeyDown}
        onKeyDownCapture={(event) => {
          if (
            event.key === "Enter" &&
            event.target instanceof Element &&
            event.target.closest('[contenteditable="true"]')
          )
            handleKeyDown(event);
        }}
      >
        <div className="min-w-0 flex-1">
          {renderEditor(
            ...propertyEditorDraft({
              field,
              ctx,
              draft,
              rootDraft,
              setDraft,
              setRootDraft,
            }),
          )}
        </div>
        {placedActions}
      </div>
    );
  }
  const collapsed = (
    <PropertyEditorTrigger
      field={field}
      fieldId={fieldId}
      readOnly={readOnly}
      restoringFocus={restoringFocus}
      trigger={trigger}
      start={start}
    >
      {renderPreview(pending ? { ...field, value: draft } : field)}
    </PropertyEditorTrigger>
  );
  if (!pending) return collapsed;
  // The actions sit outside the trigger, or clicking either of them would count
  // as clicking the row and re-open the editor underneath them.
  return (
    <div className="flex min-w-0 items-start gap-1">
      <div className="min-w-0 flex-1">{collapsed}</div>
      {placedActions}
    </div>
  );
}

function propertyEditorDraft({
  field,
  ctx,
  draft,
  rootDraft,
  setDraft,
  setRootDraft,
}: {
  field: FieldControl;
  ctx: RenderContext;
  draft: unknown;
  rootDraft: Record<string, unknown> | undefined;
  setDraft: (value: unknown) => void;
  setRootDraft: (value: Record<string, unknown>) => void;
}): [FieldControl, RenderContext] {
  return [
    {
      ...field,
      value: draft,
      onChange: (next) => {
        setDraft(next);
        if (rootDraft)
          setRootDraft(
            updatePropertyDraft({
              root: rootDraft,
              path: ctx.instancePath,
              value: next,
            }),
          );
      },
    },
    {
      ...ctx,
      ...(ctx.rootValue
        ? {
            rootValue:
              rootDraft ??
              updatePropertyDraft({
                root: ctx.rootValue,
                path: ctx.instancePath,
                value: draft,
              }),
          }
        : {}),
      ...(ctx.onRootChange
        ? {
            onRootChange: (next: Record<string, unknown>) => {
              setRootDraft(next);
              setDraft(propertyDraftValue(next, ctx.instancePath));
            },
          }
        : {}),
    },
  ];
}

function usePropertyEditorFocus(editing: boolean) {
  const scheduleFocus = useContext(PropertyFocusContext);
  const editor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLDivElement>(null);
  const restoringFocus = useRef(false);
  useLayoutEffect(() => {
    if (!editing && restoringFocus.current) {
      trigger.current?.focus();
      restoringFocus.current = false;
    }
    const container = editor.current;
    if (!editing || !container) return;
    let focusedControl: HTMLElement | null;
    const focusControl = () => {
      focusedControl =
        container.querySelector<HTMLElement>('[contenteditable="true"]') ??
        container.querySelector<HTMLElement>(
          "input:not(:disabled):not([type=hidden]), textarea:not(:disabled), select:not(:disabled), [role=combobox]",
        ) ??
        container.querySelector<HTMLElement>("button:not(:disabled)");
      focusedControl?.focus();
    };
    focusControl();
    const observer = new MutationObserver(() => {
      if (
        focusedControl &&
        !focusedControl.isConnected &&
        document.activeElement === document.body
      )
        focusControl();
    });
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [editing]);
  const advanceFocus = () => {
    const container = editor.current;
    const form = container?.closest("[data-json-schema-form]");
    if (!container || !form || !scheduleFocus)
      throw new Error("Property editor must belong to a JsonSchemaForm");
    const fields = () =>
      Array.from(
        form.querySelectorAll<HTMLElement>("[data-property-editor]"),
      ).filter((node) => node.closest("[data-json-schema-form]") === form);
    const nextIndex = fields().indexOf(container) + 1;
    const nextField = fields()[nextIndex]?.dataset.propertyEditor;
    scheduleFocus(() => {
      const updatedFields = fields();
      const next =
        updatedFields.find(
          (node) => node.dataset.propertyEditor === nextField,
        ) ?? updatedFields[nextIndex];
      const control =
        next?.getAttribute("role") === "button"
          ? next
          : next?.querySelector<HTMLElement>(
              'input:not(:disabled):not([type=hidden]), textarea:not(:disabled), select:not(:disabled), [contenteditable="true"], [role=combobox]',
            );
      if (control) control.focus();
    });
  };
  return { editor, trigger, restoringFocus, advanceFocus };
}

function PropertyEditorTrigger({
  field,
  fieldId,
  readOnly,
  restoringFocus,
  trigger,
  start,
  children,
}: {
  field: FieldControl;
  fieldId: string;
  readOnly: boolean;
  restoringFocus: React.RefObject<boolean>;
  trigger: React.RefObject<HTMLDivElement | null>;
  start: () => void;
  children: ReactNode;
}) {
  return (
    <div
      ref={trigger}
      id={fieldId}
      data-property-editor={readOnly ? undefined : fieldId}
      role={readOnly ? undefined : "button"}
      tabIndex={readOnly ? undefined : 0}
      aria-label={readOnly ? field.label : `Edit ${field.label}`}
      onFocus={(event) => {
        if (
          event.target === event.currentTarget &&
          !readOnly &&
          !restoringFocus.current
        )
          start();
      }}
      {...fieldAriaProps(field, fieldId)}
      className={cn(
        "block w-full min-w-0 rounded text-left",
        !readOnly &&
          "cursor-pointer hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      )}
      onClickCapture={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (!readOnly) start();
      }}
      onKeyDownCapture={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        if (!readOnly) start();
      }}
      onChangeCapture={(event) => {
        event.stopPropagation();
        if (!readOnly) start();
      }}
    >
      <div className="pointer-events-none [&_*]:pointer-events-none">
        {children}
      </div>
    </div>
  );
}

export function PropertiesFieldRow({
  field,
  fieldId,
  label,
  value,
  messages,
  ctx,
}: {
  field: FieldControl;
  fieldId: string;
  label: ReactNode;
  value: ReactNode;
  messages: JsonSchemaFormError[];
  ctx: RenderContext;
}) {
  const [actionsTarget, setActionsTarget] = useState<HTMLSpanElement | null>(
    null,
  );
  const nested = field.kind === "object" || field.kind === "string-map";
  return (
    <PropertyActionsContext.Provider value={actionsTarget}>
      <Properties
        showDensityMenu={false}
        density="comfortable"
        className="rounded-none border-0 border-b"
        rowClassName={cn(
          "items-center @max-md/jsf:gap-y-1 @max-md/jsf:[&>*]:col-span-full",
          propertyRowClass[ctx.size],
        )}
        gridTemplateColumns={`minmax(0, ${ctx.layout.labelMaxWidth ?? "12rem"}) minmax(0, ${ctx.layout.valueMaxWidth ?? "1fr"})`}
        items={[
          {
            key: field.key,
            value,
            ...(field.helper &&
            (field.helpDisplay ?? ctx.layout.help) !== "hover"
              ? { subtitle: field.helper }
              : {}),
            ...(nested
              ? {
                  expandable: true,
                  expanded: true,
                  renderChildren: () => value,
                }
              : {}),
          },
        ]}
        renderLabel={() => label}
        renderValue={() => (
          <div className="flex min-w-0 items-start gap-1">
            <div className="min-w-0 flex-1">
              {!nested && value}
              <FieldErrorText id={fieldErrorId(fieldId)} errors={messages} />
            </div>
            <span
              ref={setActionsTarget}
              data-property-row-actions
              className="ml-auto inline-flex shrink-0 gap-1 empty:hidden"
            />
          </div>
        )}
      />
    </PropertyActionsContext.Provider>
  );
}
