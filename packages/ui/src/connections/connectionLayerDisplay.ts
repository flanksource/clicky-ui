import type { StaticIconComponent } from "../data/Icon";
import { UiBox, UiDatabase, UiFolder, UiGlobe, UiSparkles } from "../icons";

export const connectionLayerDisplay = new Map<
  string,
  { label: string; icon: StaticIconComponent; chip: string }
>([
  [
    "db",
    {
      label: "Database",
      icon: UiDatabase,
      chip: "bg-emerald-100 text-emerald-700 ring-emerald-300/60 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-400/25",
    },
  ],
  [
    "global",
    {
      label: "Global files",
      icon: UiGlobe,
      chip: "bg-sky-100 text-sky-700 ring-sky-300/60 dark:bg-sky-400/10 dark:text-sky-300 dark:ring-sky-400/25",
    },
  ],
  [
    "app",
    {
      label: "Application files",
      icon: UiBox,
      chip: "bg-indigo-100 text-indigo-700 ring-indigo-300/60 dark:bg-indigo-400/10 dark:text-indigo-300 dark:ring-indigo-400/25",
    },
  ],
  [
    "cwd",
    {
      label: "Project files",
      icon: UiFolder,
      chip: "bg-orange-100 text-orange-700 ring-orange-300/60 dark:bg-orange-400/10 dark:text-orange-300 dark:ring-orange-400/25",
    },
  ],
  [
    "virtual",
    {
      label: "Virtual",
      icon: UiSparkles,
      chip: "bg-fuchsia-100 text-fuchsia-700 ring-fuchsia-300/60 dark:bg-fuchsia-400/10 dark:text-fuchsia-300 dark:ring-fuchsia-400/25",
    },
  ],
]);
