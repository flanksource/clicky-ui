import type { ComponentType } from "react";
import type { FallbackIconProps } from "../data/icon-fallback";
import { iconPack } from "../data/flanksource-icon-pack";
import { PendingIcon, type PackIconProps } from "../data/flanksource-icons";
import { useLazyModule } from "../data/lazy-module";

type Glyphs = Record<string, ComponentType<PackIconProps>>;

/** The pack's name map, or undefined while the pack is still being fetched. */
function useGlyphs(): { byName: Glyphs; database: ComponentType<PackIconProps> } | undefined {
  const { module: pack } = useLazyModule(iconPack);
  if (!pack) return undefined;
  return {
    byName: pack.IconMap as unknown as Glyphs,
    database: pack.Database as ComponentType<PackIconProps>,
  };
}

// FlanksourceIcon resolves a runtime icon name against @flanksource/icons' name
// map and renders the matching glyph. A host registers it as the fallback icon
// provider (`setFallbackIconProvider(clickyIconProvider(FlanksourceIcon))`) so
// name-based icons — e.g. the connection-type picker grid (x-enum-icons) —
// render. An unknown name renders nothing, so the grid falls back to the
// option's text label. Until the map arrives a name renders an empty box.
export function FlanksourceIcon({ name, className, size }: FallbackIconProps) {
  const glyphs = useGlyphs();
  if (!name) return null;
  if (!glyphs) return <PendingIcon className={className} />;
  const Glyph = glyphs.byName[name];
  if (!Glyph) return null;
  return <Glyph className={className} {...(size != null ? { width: size, height: size } : {})} />;
}

/**
 * Fetches the icon pack ahead of rendering. A server render cannot wait for it, so await this
 * first to get glyphs (here and in every other pack icon) instead of placeholders.
 */
FlanksourceIcon.preload = (): Promise<void> => iconPack.load().then(() => undefined);

export function ConnectionTypeIcon({
  type,
  className,
}: {
  type: string;
  className?: string;
}) {
  const glyphs = useGlyphs();
  if (!glyphs) return <PendingIcon className={className} />;
  const Glyph = glyphs.byName[type] ?? glyphs.database;
  return <Glyph className={className} width={16} height={16} />;
}
