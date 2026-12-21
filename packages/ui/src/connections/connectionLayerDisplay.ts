import type { StaticIconComponent } from "../data/Icon";
import { UiBox, UiDatabase, UiFolder, UiGlobe, UiSparkles } from "../icons";

export const connectionLayerDisplay = new Map<string, { label: string; icon: StaticIconComponent }>([
  ["db", { label: "Database", icon: UiDatabase }],
  ["global", { label: "Global files", icon: UiGlobe }],
  ["app", { label: "Application files", icon: UiBox }],
  ["cwd", { label: "Project files", icon: UiFolder }],
  ["virtual", { label: "Virtual", icon: UiSparkles }],
]);
