import { carriedTimeRange } from "./carriedTimeRange";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ExplorerNavContext, type ExplorerNavSlot } from "./explorer-nav-context";
import { ThemeSwitcher } from "../components/theme-switcher";
import type { PreExtension, PostExtension } from "../components/json-schema-form-types";
import type { ClickyCommandRuntime } from "../data/Clicky";
import { AppShell, type AppShellNavItem, type AppShellNavSection } from "../layout/AppShell";
import { getClickySurfaces, makeSurfaceDefinition } from "./clickyMetadata";
import {
  ARG_QUERY_PREFIX,
  AUTORUN_QUERY_PARAM,
  buildCommandHref,
  trimTrailingSlash,
  withBasePath,
} from "./commandHref";
import { useRouter } from "./router";
import { OperationCatalog } from "./OperationCatalog";
import type { ResultRenderer } from "./OperationResultView";
import { OperationCommandPage } from "./OperationCommandPage";
import {
  OperationEntityPage,
  type EntityDetailBodyRenderer,
  type EntityDetailHeaderRenderer,
} from "./OperationEntityPage";
import type { FormActionsRenderer } from "./SchemaActionForm";
import { surfaceNavSection } from "./surfaceNav";
import type { ClickySurface } from "./types";
import type { OperationsApiClient } from "./useOperations";
import { useOperations } from "./useOperations";

export type SurfaceActionLabels = Record<string, Record<string, string>>;

/** A host's own page inside the explorer's shell, beside the surfaces the spec declares. */
export type ExplorerPage = {
  /** First path segment the page answers for; everything below it is the page's own to route. */
  key: string;
  label: string;
  icon?: AppShellNavItem["icon"];
  /** Rendered edge to edge, so a page can lay out its own panes. */
  render: () => ReactNode;
};

export type EntityExplorerAppProps = {
  client: OperationsApiClient;
  /** Host pages, listed first in the sidebar. The first one is the landing page. */
  pages?: ExplorerPage[];
  basePath?: string;
  showApiExplorer?: boolean;
  /** Right-aligned top-bar cluster forwarded to AppShell's actions slot. */
  actions?: ReactNode;
  /**
   * Custom JsonSchemaForm field extensions applied to every create/edit form the
   * explorer renders — e.g. a SecretKeySelector widget keyed on an
   * `x-clicky-component` schema hint. `pre` transforms a resolved control; `post`
   * can replace the rendered value node with a custom component.
   */
  formExtensions?: { pre?: PreExtension[]; post?: PostExtension[] };
  /**
   * Optional extra footer actions added to every create/edit form (e.g. a
   * connection "Test" split-button). The renderer receives the live form value
   * and the action it submits to, so it can scope itself to a given entity.
   */
  formActions?: FormActionsRenderer;
  /** Per-surface labels keyed by x-clicky verb/actionName. */
  surfaceActionLabels?: SurfaceActionLabels;
  /**
   * @deprecated Superseded by per-surface icons emitted by the backend
   * (x-clicky-icon → ClickySurface.icon). AppShell section labels are plain
   * strings, so this group-header icon map is no longer rendered. Kept for
   * source-compatibility only.
   */
  surfaceIcons?: Record<string, ReactNode>;
  /**
   * Optional host override for the result surface. Called where an entity's
   * result table renders, with the current surface key, the raw response, and
   * the default OperationResultView element. Return `defaultView` to keep the
   * standard table, or a custom node (e.g. a LogsTable for trace/log profiles
   * flagged via x-clicky-render). Filtering/sorting policy is the host's choice.
   */
  resultRenderer?: ResultRenderer;
  /** Host override for a loaded entity's body; heading and actions remain. */
  entityDetailBodyRenderer?: EntityDetailBodyRenderer;
  /** Host override for a loaded entity's "{title}: {id}" heading. */
  entityDetailHeaderRenderer?: EntityDetailHeaderRenderer;
  /** Compact host controls (e.g. an edit icon) shown right after a surface's title or breadcrumb in the top bar. */
  surfaceTitleActions?: (surfaceKey: string) => ReactNode;
  /**
   * Per-surface paging presentation, forwarded to OperationCatalog's
   * `paginationMode`. Return undefined to keep automatic selection (a cursor
   * walk whenever the list declares a cursor); return "paged" for a surface
   * whose readers need prev/next offset controls.
   */
  surfacePaginationMode?: (surfaceKey: string) => "paged" | "infinite" | undefined;
  /**
   * Narrows which surfaces the sidebar lists (e.g. only the profiles that use a
   * chosen connection). It is navigation-only: a route that names a hidden
   * surface still resolves and renders, so a bookmark or a link never 404s
   * because of a filter the reader set elsewhere.
   */
  surfaceFilter?: (surface: ClickySurface) => boolean;
  /**
   * Parameter values the host pins on a surface's list request (and its
   * lookups and exports) — forwarded to OperationCatalog's `lockedValues`, so
   * they are never editable filters or written to the URL. Return undefined
   * for a surface that has none. A value that changes re-queries the surface.
   */
  surfaceLockedValues?: (surfaceKey: string) => Record<string, string> | undefined;
};

// SIDEBAR_COLLAPSED_KEY persists the AppShell rail collapsed flag across reloads.
const SIDEBAR_COLLAPSED_KEY = "clicky-ui:sidebar:collapsed";

const NO_PAGES: ExplorerPage[] = [];

const pagePath = (page: ExplorerPage) => `/${encodeURIComponent(page.key)}`;

export function EntityExplorerApp({
  client,
  pages = NO_PAGES,
  basePath = "",
  showApiExplorer = true,
  actions,
  formExtensions,
  formActions,
  surfaceActionLabels,
  resultRenderer,
  entityDetailBodyRenderer,
  entityDetailHeaderRenderer,
  surfaceTitleActions,
  surfacePaginationMode,
  surfaceFilter,
  surfaceLockedValues,
}: EntityExplorerAppProps) {
  const formPre = formExtensions?.pre;
  const formPost = formExtensions?.post;
  const { pathname, search = "", renderLink, navigate } = useRouter();
  const { spec, operations } = useOperations(client);
  const surfaces = useMemo(() => getClickySurfaces(spec), [spec]);
  const navSurfaces = useMemo(
    () => (surfaceFilter ? surfaces.filter(surfaceFilter) : surfaces),
    [surfaces, surfaceFilter],
  );
  const surfaceGroups = useMemo(() => groupSurfacesByParent(navSurfaces), [navSurfaces]);
  const defaultSurface = useMemo(
    () => surfaces.find((surface) => !surface.admin) ?? surfaces[0],
    [surfaces],
  );
  const relativePath = useMemo(() => stripBasePath(pathname, basePath), [basePath, pathname]);
  // Browsers report the path encoded, some routers decoded.
  const pageSegment = relativePath.split("/")[1];
  const page = pages.find((item) => item.key === pageSegment || pagePath(item) === `/${pageSegment}`);
  // What follows a host page's key is the page's own to read.
  const routedPath = page ? pagePath(page) : relativePath;
  const route = useMemo(() => parseExplorerRoute(routedPath), [routedPath]);
  const resolvedRoute = useMemo(() => resolveRouteSurface(route, surfaces), [route, surfaces]);
  const commandRuntime = useMemo<ClickyCommandRuntime>(
    () => ({
      client,
      hrefForCommand: (resolved) => buildCommandHref(basePath, resolved),
      onNavigate: (resolved) => {
        const href = buildCommandHref(basePath, resolved);
        if (!href) return;
        navigate(href);
      },
    }),
    [basePath, client, navigate],
  );
  const { initialValues: commandInitialValues } = useMemo(
    () =>
      resolvedRoute.kind === "command"
        ? readCommandQueryParams()
        : { initialValues: {}, autoRun: false },
    [resolvedRoute.kind, pathname],
  );
  const explorerDefinition = useMemo(
    () => ({
      key: "explorer",
      title: "API Explorer",
      description: "Every operation exposed by the current OpenAPI spec.",
    }),
    [],
  );
  const activeSurfaceKey = resolvedRoute.kind === "surface" ? resolvedRoute.surface?.key : undefined;
  const navSections = useMemo<AppShellNavSection[]>(() => {
    const sections: AppShellNavSection[] = surfaceGroups.map((group) =>
      surfaceNavSection(group.label, group.surfaces, {
        isActive: (surface) => isSurfaceRouteActive(resolvedRoute, surface.key),
        hrefFor: (surface) =>
          withBasePath(basePath, `/${surface.key}`) +
          (surface.key === activeSurfaceKey ? "" : carriedTimeRange(operations, { from: activeSurfaceKey, to: surface.key, search })),
      }),
    );
    if (pages.length > 0) {
      sections.unshift({
        items: pages.map((item) => ({
          key: item.key,
          label: item.label,
          ...(item.icon ? { icon: item.icon } : {}),
          active: item.key === page?.key,
          to: withBasePath(basePath, pagePath(item)),
        })),
      });
    }
    if (showApiExplorer) {
      sections.push({
        items: [
          {
            key: explorerDefinition.key,
            label: explorerDefinition.title,
            active: resolvedRoute.kind === "explorer" || resolvedRoute.kind === "command",
            to: withBasePath(basePath, "/explorer"),
          },
        ],
      });
    }
    return sections;
  }, [surfaceGroups, basePath, resolvedRoute, activeSurfaceKey, operations, search, showApiExplorer, explorerDefinition, pages, page]);

  const [navContainer, setNavContainer] = useState<HTMLElement | null>(null);
  const [navClaims, setNavClaims] = useState(0);
  const claimNav = useCallback(() => {
    setNavClaims((count) => count + 1);
    return () => setNavClaims((count) => count - 1);
  }, []);
  const surface = resolvedRoute.kind === "surface" ? resolvedRoute.surface : undefined;
  const titleActions = surface ? surfaceTitleActions?.(surface.key) : undefined;
  const paginationMode = surface ? surfacePaginationMode?.(surface.key) : undefined;
  // Keyed by content so a host function that rebuilds an equal object every
  // render does not re-query the surface.
  const lockedValuesKey = JSON.stringify((surface && surfaceLockedValues?.(surface.key)) ?? null);
  const lockedValues = useMemo(
    () => (JSON.parse(lockedValuesKey) as Record<string, string> | null) ?? undefined,
    [lockedValuesKey],
  );
  // The container only exists while a surface is resolved, so a portal
  // mounted before the spec loads renders nothing rather than a bare crumb.
  const navSlot = useMemo<ExplorerNavSlot>(
    () => ({
      container: surface || page ? navContainer : null,
      title: page?.label ?? surface?.title ?? "",
      titleActions,
      claim: claimNav,
    }),
    [claimNav, navContainer, page, surface, titleActions],
  );

  useEffect(() => {
    const landing = pages[0] ? pagePath(pages[0]) : defaultSurface && `/${defaultSurface.key}`;
    if (landing == null || relativePath !== "/") return;
    navigate(withBasePath(basePath, landing), { replace: true });
  }, [basePath, defaultSurface, pages, relativePath, navigate]);

  const content = (
    <AppShell
      brand={
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">
            {spec?.info.title ?? "Clicky Explorer"}
          </div>
          <div className="truncate text-xs text-sidebar-foreground/60">
            Metadata-driven entity explorer
          </div>
        </div>
      }
      navSections={navSections}
      sidebarFooter={() => <ThemeSwitcher />}
      {...(actions ? { actions } : {})}
      // The page header belongs to the host, not to OperationCatalog — the
      // catalog renders only its results. OperationEntityPage still titles
      // itself, so this covers the collection route only.
      //
      // It rides in the top bar rather than a bodyHeader row: next to the rail
      // that bar is otherwise empty, and the row it replaces cost the result
      // table ~72px of the viewport it needs to keep its sticky head and
      // pagination footer on screen without the page itself scrolling.
      {...(page
        ? {
            nav: (
              <>
                {navClaims === 0 && (
                  <h1 className="min-w-0 flex-1 truncate text-base font-semibold tracking-tight">{page.label}</h1>
                )}
                <div ref={setNavContainer} data-slot="explorer-nav" className="contents" />
              </>
            ),
          }
        : resolvedRoute.kind === "surface" && resolvedRoute.surface
        ? {
            nav: (
              <>
                {navClaims === 0 && (
                  <div className="flex min-w-0 flex-1 items-baseline gap-density-2">
                    <h1 className="min-w-0 truncate text-base font-semibold tracking-tight">
                      {resolvedRoute.surface.title}
                    </h1>
                    {titleActions ? (
                      <div className="flex shrink-0 items-center self-center">{titleActions}</div>
                    ) : null}
                    <p className="hidden min-w-0 truncate text-sm text-muted-foreground lg:block">
                      {makeSurfaceDefinition(resolvedRoute.surface).description}
                    </p>
                  </div>
                )}
                <div ref={setNavContainer} data-slot="explorer-nav" className="contents" />
              </>
            ),
          }
        : {})}
      collapsedStorageKey={SIDEBAR_COLLAPSED_KEY}
      // Results are wide tables, not prose — let them use the whole workspace
      // instead of the centred reading column.
      contentWidth="full"
      contentClassName={page ? "p-0" : "p-6"}
    >
      {page ? (
          page.render()
        ) : resolvedRoute.kind === "surface" ? (
          resolvedRoute.surface ? (
            <OperationCatalog
              // Filter state is seeded from the URL when the catalog mounts and
              // written back to it, so one instance spanning two surfaces would
              // carry the first surface's filters onto the second's URL. Keying
              // on the surface makes each one start from its own query string.
              key={resolvedRoute.surface.key}
              definition={makeSurfaceDefinition(resolvedRoute.surface)}
              entities={[resolvedRoute.surface.entity]}
              client={client}
              renderLink={renderLink}
              surfaceKey={resolvedRoute.surface.key}
              commandRuntime={commandRuntime}
              {...(formPre ? { formPre } : {})}
            {...(formPost ? { formPost } : {})}
            {...(formActions ? { formActions } : {})}
            {...(surfaceActionLabels?.[resolvedRoute.surface.key]
              ? { actionLabels: surfaceActionLabels[resolvedRoute.surface.key] }
              : {})}
            {...(resultRenderer ? { resultRenderer } : {})}
            {...(paginationMode ? { paginationMode } : {})}
            {...(lockedValues ? { lockedValues } : {})}
            />
          ) : (
            <UnknownSurface surfaceKey={resolvedRoute.surfaceKey} />
          )
        ) : resolvedRoute.kind === "entity" ? (
          resolvedRoute.surface ? (
            <OperationEntityPage
              definition={makeSurfaceDefinition(resolvedRoute.surface)}
              entities={[resolvedRoute.surface.entity]}
              client={client}
              renderLink={renderLink}
              surfaceKey={resolvedRoute.surface.key}
              backHref={withBasePath(basePath, `/${resolvedRoute.surface.key}`)}
              backLabel={`Back to ${resolvedRoute.surface.title}`}
              commandRuntime={commandRuntime}
              {...(formPre ? { formPre } : {})}
            {...(formPost ? { formPost } : {})}
            {...(formActions ? { formActions } : {})}
            {...(surfaceActionLabels?.[resolvedRoute.surface.key]
              ? { actionLabels: surfaceActionLabels[resolvedRoute.surface.key] }
              : {})}
            {...(entityDetailBodyRenderer ? { entityDetailBodyRenderer } : {})}
            {...(entityDetailHeaderRenderer ? { entityDetailHeaderRenderer } : {})}
            {...(resolvedRoute.id ? { id: resolvedRoute.id } : {})}
            />
          ) : (
            <UnknownSurface surfaceKey={resolvedRoute.surfaceKey} />
          )
        ) : resolvedRoute.kind === "command" ? (
          <OperationCommandPage
            client={client}
            backHref={withBasePath(basePath, "/explorer")}
            backLabel="Back to API Explorer"
            renderLink={renderLink}
            commandRuntime={commandRuntime}
            initialValues={commandInitialValues}
            autoRun={true}
            {...(resolvedRoute.operationId ? { operationId: resolvedRoute.operationId } : {})}
          />
        ) : resolvedRoute.kind === "explorer" ? (
          <OperationCatalog
            definition={explorerDefinition}
            entities={[]}
            allOperations
            client={client}
            renderLink={renderLink}
            commandRuntime={commandRuntime}
          />
        ) : defaultSurface == null ? (
          <div className="text-sm text-muted-foreground">Loading surfaces…</div>
        ) : (
          <div className="text-sm text-muted-foreground">Redirecting…</div>
        )}
    </AppShell>
  );

  return <ExplorerNavContext.Provider value={navSlot}>{content}</ExplorerNavContext.Provider>;
}

type ExplorerRoute =
  | { kind: "root" }
  | { kind: "explorer" }
  | { kind: "command"; operationId?: string }
  | { kind: "surface"; surfaceKey: string; surface?: ClickySurface }
  | {
      kind: "entity";
      surfaceKey: string;
      surface?: ClickySurface;
      id?: string;
    };

function parseExplorerRoute(pathname: string): ExplorerRoute {
  const normalized = trimTrailingSlash(pathname) || "/";
  if (normalized === "/") {
    return { kind: "root" };
  }

  const segments = normalized.replace(/^\/+/, "").split("/");
  if (segments[0] === "explorer") {
    return { kind: "explorer" };
  }
  if (segments[0] === "commands") {
    return segments[1] ? { kind: "command", operationId: segments[1] } : { kind: "command" };
  }
  const surfaceKey = segments[0] ?? "";
  if (segments[1]) {
    return {
      kind: "entity",
      surfaceKey,
      id: decodeURIComponent(segments[1]),
    };
  }
  return { kind: "surface", surfaceKey };
}

function resolveRouteSurface(route: ExplorerRoute, surfaces: ClickySurface[]): ExplorerRoute {
  if (route.kind !== "surface" && route.kind !== "entity") {
    return route;
  }
  const surface = surfaces.find((item) => item.key === route.surfaceKey);
  return surface ? { ...route, surface } : route;
}

function isSurfaceRouteActive(route: ExplorerRoute, surfaceKey: string) {
  return (
    (route.kind === "surface" && route.surfaceKey === surfaceKey) ||
    (route.kind === "entity" && route.surfaceKey === surfaceKey)
  );
}

function stripBasePath(pathname: string, basePath: string) {
  const base = trimTrailingSlash(basePath);
  if (!base || base === "/") {
    return trimTrailingSlash(pathname) || "/";
  }
  if (pathname === base) {
    return "/";
  }
  if (pathname.startsWith(`${base}/`)) {
    return trimTrailingSlash(pathname.slice(base.length)) || "/";
  }
  return trimTrailingSlash(pathname) || "/";
}

function UnknownSurface({ surfaceKey }: { surfaceKey: string }) {
  return (
    <div className="p-6 text-sm text-muted-foreground">
      Unknown surface: <code>{surfaceKey}</code>
    </div>
  );
}

const LEGACY_AUTORUN_QUERY_PARAM = "__autoRun";

type SurfaceGroup = {
  parent: string; // the slug; "" for surfaces that declared no parent
  label: string; // display name in the sidebar
  surfaces: ClickySurface[];
};

// groupSurfacesByParent buckets surfaces by their ClickySurface.parent slug,
// preserving the order surfaces appeared in the spec. Surfaces with no parent
// fall into a trailing "" bucket labelled "Other", except one other surfaces
// name as their parent: it heads their section, rather than sitting under
// "Other" with the same name as the section beside it.
function groupSurfacesByParent(surfaces: ClickySurface[]): SurfaceGroup[] {
  const order: string[] = [];
  const buckets = new Map<string, ClickySurface[]>();
  const parents = new Set(surfaces.map((surface) => surface.parent).filter(Boolean));
  for (const surface of surfaces) {
    const heads = !surface.parent && [surface.key, surface.entity].find((name) => parents.has(name));
    const parent = heads || (surface.parent ?? "");
    if (!buckets.has(parent)) {
      buckets.set(parent, []);
      order.push(parent);
    }
    if (heads) buckets.get(parent)!.unshift(surface);
    else buckets.get(parent)!.push(surface);
  }
  return order.map((parent) => ({
    parent,
    label: parent === "" ? "Other" : titleCase(parent),
    surfaces: buckets.get(parent)!,
  }));
}

function titleCase(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function readCommandQueryParams(): { initialValues: Record<string, string>; autoRun: boolean } {
  if (typeof window === "undefined") {
    return { initialValues: {}, autoRun: false };
  }
  const search = new URLSearchParams(window.location.search);
  const initialValues: Record<string, string> = {};
  let autoRun = false;
  const positional: string[] = [];

  for (const [key, value] of search.entries()) {
    if (key === AUTORUN_QUERY_PARAM || key === LEGACY_AUTORUN_QUERY_PARAM) {
      autoRun = value === "1" || value === "true";
      continue;
    }
    if (key.startsWith(ARG_QUERY_PREFIX)) {
      const index = Number.parseInt(key.slice(ARG_QUERY_PREFIX.length), 10);
      if (Number.isFinite(index) && index >= 0) {
        positional[index] = value;
      }
      continue;
    }
    initialValues[key] = value;
  }

  const packedArgs = positional.filter((value) => value !== undefined).join(" ");
  if (packedArgs !== "") {
    initialValues.args = packedArgs;
  }

  return { initialValues, autoRun };
}
