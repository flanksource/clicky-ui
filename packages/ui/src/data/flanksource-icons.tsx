import type { ComponentType, ReactElement, SVGProps } from "react";
import { iconPack } from "./flanksource-icon-pack";
import { useLazyModule } from "./lazy-module";

type IconPack = typeof import("@flanksource/icons/mi");
export type PackIconName = Exclude<keyof IconPack, "IconMap">;
export type PackIconProps = SVGProps<SVGSVGElement> & {
  size?: string | number;
  title?: string;
};

/**
 * An empty svg taking the box the glyph will take, so nothing shifts when it arrives. The pack
 * sizes a square glyph from `size` alone (default 1em), so `width`/`height` are ignored here too.
 */
export function PendingIcon({ size, width: _width, height: _height, title, ...rest }: PackIconProps) {
  const box = size ?? "1em";
  return (
    <svg {...rest} aria-hidden data-icon-pending width={box} height={box}>
      {title ? <title>{title}</title> : null}
    </svg>
  );
}

/** A fixed glyph from the pack, usable wherever a static icon component is expected. */
function packIcon(name: PackIconName): (props: PackIconProps) => ReactElement {
  function PackIcon(props: PackIconProps): ReactElement {
    const { module: pack } = useLazyModule(iconPack);
    if (!pack) return <PendingIcon {...props} />;
    const Glyph = pack[name] as ComponentType<PackIconProps>;
    return <Glyph {...props} />;
  }
  PackIcon.displayName = `PackIcon(${name})`;
  return PackIcon;
}

export const K8SConfigmap = packIcon("K8SConfigmap");
export const K8SDeployment = packIcon("K8SDeployment");
export const K8SIngress = packIcon("K8SIngress");
export const K8SPod = packIcon("K8SPod");
export const K8SSecret = packIcon("K8SSecret");
export const K8SService = packIcon("K8SService");
export const K8SServiceaccount = packIcon("K8SServiceaccount");
export const K8SStatefulset = packIcon("K8SStatefulset");
export const Helm = packIcon("Helm");
export const Vault = packIcon("Vault");
