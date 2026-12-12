import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { TabButton, type TabButtonVariant } from "../data/TabButton";
import type { StaticIconComponent } from "../data/Icon";
import { useUrlState } from "../hooks/use-url-state";

export type TabItem = {
  /** Stable id; also the value compared against the selected `value`. */
  id: string;
  /** Visible label. */
  label: ReactNode;
  /** Optional leading icon (icon name or component). */
  icon?: string | StaticIconComponent;
  /** Optional count badge; hidden when zero. */
  count?: number;
  /** Classes for the count badge background. */
  countColor?: string;
  /** Disables the tab: it cannot be clicked, focused or reached with the arrow keys. */
  disabled?: boolean;
};

type TabsBaseProps = {
  /** Tabs to render, in order. */
  tabs: TabItem[];
  /** Visual style. Defaults to `underline`. */
  variant?: TabButtonVariant;
  /** Classes applied to the wrapper around the scrolling tablist. */
  className?: string;
  /**
   * Opts into ARIA pairing with {@link TabPanel}: each tab gets
   * `id="<idPrefix>-tab-<id>"` and `aria-controls="<idPrefix>-panel-<id>"`.
   * Only set it when a matching `TabPanel` is rendered for every tab.
   */
  idPrefix?: string;
  /** Accessible name of the tablist. */
  "aria-label"?: string;
  /** Id of an element that names the tablist. */
  "aria-labelledby"?: string;
};

export type ControlledTabsProps = TabsBaseProps & {
  /** Currently selected tab id. */
  value: string;
  /** Called with the next tab id when a tab is clicked or reached with the keyboard. */
  onChange: (id: string) => void;
  urlParam?: undefined;
  defaultValue?: undefined;
};

export type UrlBoundTabsProps = TabsBaseProps & {
  /**
   * Binds the selected tab to this query-string key through the RouterAdapter
   * (which must supply `search`; see `useUrlState`). The first enabled tab is
   * selected, and its key left out of the URL, until another is chosen. An id
   * in the URL that matches no tab throws.
   */
  urlParam: string;
  /** Tab selected while the param is absent. Defaults to the first enabled tab. */
  defaultValue?: string;
  /** Also notified of every change. */
  onChange?: (id: string) => void;
  value?: undefined;
};

export type TabsProps = ControlledTabsProps | UrlBoundTabsProps;

const TAB_KEYS = new Set(["ArrowLeft", "ArrowRight", "Home", "End"]);

/**
 * A tab strip built on {@link TabButton}: a WAI-ARIA tablist with a roving
 * tabindex (arrow keys, Home and End move focus and selection, skipping
 * disabled tabs) that scrolls horizontally when the tabs do not fit. Defaults
 * to the `underline` variant — the row carries a bottom border and the active
 * tab's underline overlaps it. Controlled through `value`/`onChange`, or bound
 * to a search param with `urlParam`. Render the matching panel yourself, or
 * with {@link TabPanel}.
 */
export function Tabs(props: TabsProps) {
  if (props.urlParam !== undefined) return <UrlBoundTabs {...props} />;
  return <TabsView {...props} />;
}

function UrlBoundTabs({ urlParam, defaultValue, onChange, tabs, ...rest }: UrlBoundTabsProps) {
  const fallback = defaultValue ?? tabs.find((tab) => !tab.disabled)?.id;
  if (fallback === undefined) throw new Error(`Tabs urlParam="${urlParam}" needs at least one enabled tab`);
  const [value, setValue] = useUrlState<string>(urlParam, {
    defaultValue: fallback,
    parse: (raw) => {
      if (!tabs.some((tab) => tab.id === raw)) {
        throw new Error(`unknown tab "${raw}"; expected one of: ${tabs.map((tab) => tab.id).join(", ")}`);
      }
      return raw;
    },
    serialize: (id) => id,
  });
  return (
    <TabsView
      {...rest}
      tabs={tabs}
      value={value}
      onChange={(id) => {
        setValue(id);
        onChange?.(id);
      }}
    />
  );
}

function TabsView({
  tabs,
  value,
  onChange,
  variant = "underline",
  className,
  idPrefix,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: TabsBaseProps & { value: string; onChange: (id: string) => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  const enabled = tabs.filter((tab) => !tab.disabled);
  const selected = tabs.find((tab) => tab.id === value);
  // Exactly one tab sits in the tab order: the selected one, or — when nothing
  // (enabled) is selected — the first enabled tab, so the strip stays reachable.
  const focusable = selected && !selected.disabled ? selected.id : enabled[0]?.id;

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [value]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!TAB_KEYS.has(event.key) || enabled.length === 0) return;
    const elements = [...(listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
    const origin = (event.target as HTMLElement).closest<HTMLElement>('[role="tab"]');
    const originId = tabs[elements.indexOf(origin as HTMLElement)]?.id;
    const index = enabled.findIndex((tab) => tab.id === originId);
    const nextIndex =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? enabled.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + enabled.length) % enabled.length;
    const next = enabled[nextIndex];
    if (!next) return;
    event.preventDefault();
    elements[tabs.indexOf(next)]?.focus();
    if (next.id !== value) onChange(next.id);
  };

  return (
    <div className={cn(variant === "underline" && "border-b border-border", className)}>
      <div
        ref={listRef}
        role="tablist"
        {...(ariaLabel ? { "aria-label": ariaLabel } : {})}
        {...(ariaLabelledBy ? { "aria-labelledby": ariaLabelledBy } : {})}
        onKeyDown={onKeyDown}
        // overflow-x-auto turns overflow-y into auto as well, which would clip
        // the underline tab's 1px overlap of the wrapper border; the padding
        // and negative margin pull that pixel back inside the scrollport.
        className={cn(
          "flex flex-nowrap items-center gap-density-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]",
          variant === "underline" && "-mb-px pb-px",
        )}
      >
        {tabs.map((tab) => (
          <TabButton
            key={tab.id}
            active={tab.id === value}
            onClick={() => onChange(tab.id)}
            label={tab.label}
            variant={variant}
            tabIndex={tab.id === focusable ? 0 : -1}
            className="shrink-0 whitespace-nowrap"
            {...(tab.disabled ? { disabled: true } : {})}
            {...(idPrefix ? { id: tabDomId(idPrefix, tab.id), controls: panelDomId(idPrefix, tab.id) } : {})}
            {...(tab.icon !== undefined ? { icon: tab.icon } : {})}
            {...(tab.count !== undefined ? { count: tab.count } : {})}
            {...(tab.countColor !== undefined ? { countColor: tab.countColor } : {})}
          />
        ))}
      </div>
    </div>
  );
}

function tabDomId(idPrefix: string, id: string): string {
  return `${idPrefix}-tab-${id}`;
}

function panelDomId(idPrefix: string, id: string): string {
  return `${idPrefix}-panel-${id}`;
}

export type TabPanelProps = {
  /** The same `idPrefix` given to {@link Tabs}. */
  idPrefix: string;
  /** The id of the tab this panel belongs to. */
  id: string;
  /** Whether this tab is selected. An inactive panel renders nothing. */
  active: boolean;
  children: ReactNode;
  className?: string;
};

/** The panel for one {@link Tabs} tab: `role="tabpanel"` named by its tab. */
export function TabPanel({ idPrefix, id, active, children, className }: TabPanelProps) {
  if (!active) return null;
  return (
    <div
      role="tabpanel"
      id={panelDomId(idPrefix, id)}
      aria-labelledby={tabDomId(idPrefix, id)}
      tabIndex={0}
      className={className}
    >
      {children}
    </div>
  );
}
