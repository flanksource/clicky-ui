import { UiDotsVertical } from "../../icons";
import { cn } from "../../lib/utils";
import { Icon } from "../Icon";
import {
  RuntimeBarActions,
  type RuntimeBarActionsProps,
} from "./RuntimeBarActions";
import {
  RuntimeBarIdentity,
  type RuntimeBarIdentityProps,
} from "./RuntimeBarIdentity";
import { RuntimeSegmentCaption } from "./RuntimeBarSegment";
import { useRuntimeBarOverflow } from "./use-runtime-bar-overflow";

export function RuntimeBarLayout({
  identity,
  actions,
  ariaLabel,
  className,
}: {
  identity: RuntimeBarIdentityProps;
  actions: RuntimeBarActionsProps;
  ariaLabel: string;
  className?: string | undefined;
}) {
  const { containerRef, measurementRef, visibleCount } =
    useRuntimeBarOverflow();
  const supplied = actions.fields?.filter((field) => field.isSet) ?? [];
  const hasMenu = Boolean(actions.fields?.length || actions.menu?.length);
  return (
    <div
      ref={containerRef}
      className={cn("relative w-full min-w-0", className)}
    >
      <div
        role="group"
        aria-label={ariaLabel}
        className="inline-flex h-control-h max-w-full items-stretch overflow-hidden rounded-md border border-input bg-background pointer-coarse:h-auto"
      >
        <RuntimeBarIdentity {...identity} />
        <RuntimeBarActions {...actions} visibleCount={visibleCount} />
      </div>
      {/* In flow at zero height so the container's intrinsic width is the full
          uncollapsed bar: a shrink-to-fit parent (a flex or inline row) then
          offers that width, and fields collapse only when it is not there. */}
      {hasMenu && (
        <div
          data-runtime-bar-measure=""
          className="pointer-events-none invisible h-0 overflow-hidden"
          aria-hidden="true"
        >
          <div
            ref={measurementRef}
            className="flex w-max items-stretch border border-transparent"
          >
            <RuntimeBarIdentity {...identity} measure />
            {supplied.map((field) => (
              <div
                key={field.id}
                className="flex h-control-h items-center gap-1.5 border-l border-border px-density-2"
              >
                <RuntimeSegmentCaption>{field.caption}</RuntimeSegmentCaption>
              </div>
            ))}
            <div className="flex h-control-h border-l border-border">
              <div className="flex items-center justify-center px-density-2 pointer-coarse:min-w-11">
                <Icon
                  icon={UiDotsVertical}
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
