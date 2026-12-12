import { Select } from "../components/select";
import { UiChevronDown, UiChevronUp, UiClose, UiCollapseAll, UiExpandAll } from "../icons";
import { cn } from "../lib/utils";
import { Icon, type StaticIconComponent } from "./Icon";

type GroupingControlMode = {
  value: string;
  label: string;
};

export type DataTableGroupingControlsProps = {
  modes: GroupingControlMode[];
  value: string;
  hasGroups: boolean;
  allExpanded: boolean;
  allCollapsed: boolean;
  onModeChange: (value: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
};

export function DataTableGroupingControls({
  modes,
  value,
  hasGroups,
  allExpanded,
  allCollapsed,
  onModeChange,
  onExpandAll,
  onCollapseAll,
}: DataTableGroupingControlsProps) {
  return (
    <div
      className="flex shrink-0 items-center gap-1"
      role="group"
      aria-label="Grouping controls"
    >
      <div className="w-44 shrink-0">
        <Select
          aria-label="Group rows by"
          value={value}
          options={modes}
          onChange={(event) => onModeChange(event.target.value)}
        />
      </div>
      <GroupingButton
        label="Expand all groups"
        pressed={allExpanded}
        disabled={!hasGroups}
        onClick={onExpandAll}
        icon={UiExpandAll}
      />
      <GroupingButton
        label="Collapse all groups"
        pressed={allCollapsed}
        disabled={!hasGroups}
        onClick={onCollapseAll}
        icon={UiCollapseAll}
      />
    </div>
  );
}

export type DataTableGroupByOption = {
  value: string;
  label: string;
};

export type DataTableGroupByPickerProps = {
  /** Every field that may become a level. */
  options: readonly DataTableGroupByOption[];
  /** The levels, outermost first. Controlled: the picker never keeps its own copy. */
  value: readonly string[];
  onChange: (value: string[]) => void;
  /** Fewest levels the host accepts; removal is disabled at this count. Defaults to 0 (ungrouped). */
  minLevels?: number;
  /** Most levels the host accepts; the add control disappears at this count. Defaults to every option. */
  maxLevels?: number;
  /** Accessible name of the whole control. Defaults to "Group by". */
  label?: string;
  className?: string;
};

/**
 * An ordered multi-level group-by picker: choose fields, reorder them with
 * up/down buttons (each named after its field, so a screen reader hears
 * "Move Ledger up"), and remove them. Pure and controlled; the host owns the
 * `string[]` and decides what each level means (server-side grouping, a URL
 * param). A value that is not an option, repeats a field or exceeds `maxLevels`
 * throws, because a silently dropped level would group by something the reader
 * cannot see.
 */
export function DataTableGroupByPicker({
  options,
  value,
  onChange,
  minLevels = 0,
  maxLevels = options.length,
  label = "Group by",
  className,
}: DataTableGroupByPickerProps) {
  const labels = new Map(options.map((option) => [option.value, option.label]));
  const seen = new Set<string>();
  for (const level of value) {
    if (!labels.has(level)) {
      throw new Error(`DataTableGroupByPicker value "${level}" is not one of its options`);
    }
    if (seen.has(level)) {
      throw new Error(`DataTableGroupByPicker value lists "${level}" more than once`);
    }
    seen.add(level);
  }
  if (value.length > maxLevels) {
    throw new Error(`DataTableGroupByPicker value has ${value.length} levels but maxLevels is ${maxLevels}`);
  }
  const available = options.filter((option) => !seen.has(option.value));
  const move = (index: number, step: -1 | 1) => {
    const next = [...value];
    [next[index], next[index + step]] = [next[index + step]!, next[index]!];
    onChange(next);
  };

  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-1", className)} role="group" aria-label={label}>
      {value.length === 0 ? (
        <span className="text-xs text-muted-foreground">Not grouped</span>
      ) : (
        <ol className="flex flex-wrap items-center gap-1">
          {value.map((level, index) => {
            const name = labels.get(level)!;
            return (
              <li
                key={level}
                data-level={level}
                className="inline-flex h-control-h items-center gap-0.5 rounded-md border border-border bg-background pl-2 text-sm"
              >
                <span className="text-xs tabular-nums text-muted-foreground" aria-hidden>{index + 1}</span>
                <span className="px-1 font-medium">{name}</span>
                <LevelButton label={`Move ${name} up`} icon={UiChevronUp} disabled={index === 0} onClick={() => move(index, -1)} />
                <LevelButton label={`Move ${name} down`} icon={UiChevronDown} disabled={index === value.length - 1} onClick={() => move(index, 1)} />
                <LevelButton
                  label={`Remove ${name} from grouping`}
                  icon={UiClose}
                  disabled={value.length <= minLevels}
                  onClick={() => onChange(value.filter((candidate) => candidate !== level))}
                />
              </li>
            );
          })}
        </ol>
      )}
      {available.length > 0 && value.length < maxLevels ? (
        <div className="w-44 shrink-0">
          <Select
            aria-label="Add group level"
            value=""
            placeholder={value.length === 0 ? "Group by…" : "Then by…"}
            options={available}
            onChange={(event) => onChange([...value, event.target.value])}
          />
        </div>
      ) : null}
    </div>
  );
}

function LevelButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: StaticIconComponent;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon icon={icon} className="text-xs" />
    </button>
  );
}

function GroupingButton({
  label,
  pressed,
  disabled,
  onClick,
  icon,
}: {
  label: string;
  pressed: boolean;
  disabled: boolean;
  onClick: () => void;
  icon: StaticIconComponent;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-control-h w-control-h items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50",
        pressed && "bg-accent text-accent-foreground",
      )}
    >
      <Icon icon={icon} className="text-sm" />
    </button>
  );
}
