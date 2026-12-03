import { UiChevronRight } from "../../icons";
import type { PlaygroundSample } from "./api.ts";

interface SampleNavigatorProps {
  samples: PlaygroundSample[];
  /** The Input editor's document; the sample it equals is the current one. */
  input: string;
  /** Loads a sample's input into the Input editor. */
  onSelect: (input: string) => void;
}

const EDITED = "";

/**
 * Steps the Input editor through the host's samples. An input that matches no
 * sample (edited by hand, or seeded by the host) shows as "Edited", and the
 * arrows then start from the first or last sample.
 */
export function SampleNavigator({ samples, input, onSelect }: SampleNavigatorProps) {
  const current = samples.findIndex((sample) => sample.input.trim() === input.trim());
  const go = (index: number) => {
    const sample = samples[(index + samples.length) % samples.length];
    if (sample) onSelect(sample.input);
  };
  const arrow = "rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Samples">
      <button type="button" className={arrow} aria-label="Previous sample" title="Previous sample"
        onClick={() => go(current < 0 ? samples.length - 1 : current - 1)}>
        <UiChevronRight className="size-3.5 rotate-180" aria-hidden="true" />
      </button>
      <select
        aria-label="Sample"
        className="h-6 max-w-48 rounded border border-border bg-background px-1 text-xs"
        value={current < 0 ? EDITED : samples[current]!.id}
        onChange={(event) => {
          const sample = samples.find((candidate) => candidate.id === event.target.value);
          if (sample) onSelect(sample.input);
        }}
      >
        {current < 0 ? <option value={EDITED}>Edited</option> : null}
        {samples.map((sample, index) => (
          <option key={sample.id} value={sample.id}>
            {`${sample.label} (${index + 1}/${samples.length})`}
          </option>
        ))}
      </select>
      <button type="button" className={arrow} aria-label="Next sample" title="Next sample"
        onClick={() => go(current + 1)}>
        <UiChevronRight className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
