import type { KeyboardEvent } from "react";
import { cn } from "../lib/utils";
import { Icon, type StaticIconComponent } from "../data/Icon";
import { UiSearch } from "../icons";
import type { CommandPaletteInputProps } from "../overlay/CommandPalette";
import { ALL_CONTEXT_SCOPE } from "./OperationEntityContextPicker.model";

export type ContextScopeChip = {
  key: string;
  label: string;
  icon?: string | StaticIconComponent | undefined;
  color?: string | undefined;
  title?: string | undefined;
};

export type OperationEntityContextPaletteInputProps = {
  /** The palette's combobox wiring: focus, ARIA and list navigation. */
  combobox: CommandPaletteInputProps;
  scopes: ContextScopeChip[];
  scope: string;
  query: string;
  onQueryChange: (value: string) => void;
  onScopeChange: (scopeKey: string) => void;
  onCycleScope: (direction: 1 | -1) => void;
};

/**
 * Scope chips over a search field, rendered in CommandPalette's `customInput`
 * slot. The field is the palette's combobox; Tab cycles the scope and Backspace
 * on an empty query returns to All, every other key drives the list.
 */
export function OperationEntityContextPaletteInput({
  combobox,
  scopes,
  scope,
  query,
  onQueryChange,
  onScopeChange,
  onCycleScope,
}: OperationEntityContextPaletteInputProps) {
  const { inputRef, onKeyDown: paletteKeyDown, ...aria } = combobox;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Tab") {
      event.preventDefault();
      onCycleScope(event.shiftKey ? -1 : 1);
    } else if (event.key === "Backspace" && query === "" && scope !== ALL_CONTEXT_SCOPE) {
      event.preventDefault();
      onScopeChange(ALL_CONTEXT_SCOPE);
    }
    paletteKeyDown(event);
  };

  const active = scopes.find((entry) => entry.key === scope);
  const chips: ContextScopeChip[] = [{ key: ALL_CONTEXT_SCOPE, label: "All" }, ...scopes];

  return (
    <div className="flex flex-col gap-density-2">
      <div role="group" aria-label="Scope" className="flex flex-wrap gap-density-1">
        {chips.map((chip) => {
          const selected = chip.key === scope;
          return (
            <button
              key={chip.key || "all"}
              type="button"
              tabIndex={-1}
              aria-pressed={selected}
              title={chip.title ?? chip.label}
              // Keep focus in the search field while a chip is clicked.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onScopeChange(chip.key)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs",
                selected
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border text-muted-foreground hover:bg-accent",
              )}
            >
              {chip.icon !== undefined && (
                <span style={chip.color ? { color: chip.color } : undefined}>
                  <Icon {...(typeof chip.icon === "string" ? { name: chip.icon } : { icon: chip.icon })} />
                </span>
              )}
              {chip.label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-density-2">
        <Icon icon={UiSearch} className="shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          type="text"
          {...aria}
          aria-label="Search context"
          value={query}
          placeholder={active ? `Search ${active.label}…` : "Search all context…"}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={onKeyDown}
          className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-placeholder"
        />
      </div>
    </div>
  );
}
