import { useState, type ReactNode } from "react";
import { Icon } from "../data/Icon";
import { UiChevronDown, UiChevronRight } from "../icons";
import { cn } from "../lib/utils";
import { ContextMenu } from "../overlay/ContextMenu";
import type { RenderLink } from "../rpc/EndpointList";
import { useRouter } from "../rpc/router";
import { NavTree } from "./AppShell.nav.tree";
import type {
  AppShellNavGroup,
  AppShellNavItem,
  AppShellNavSection,
} from "./AppShell";
import {
  NAV_DRAG_ROW_CLASS,
  NAV_DRAG_ZONE_CLASS,
  useNavDrag,
  type NavDragState,
} from "./AppShell.nav.drag";
import {
  isNavItemActive,
  NavPathnameContext,
  resolveNavOrder,
  useNavPathname,
} from "./AppShell.nav.match";

// Per-group collapsed state. Owned by the host (AppShell, or NavigationTree
// outside it) via `useGroupCollapsed` and passed down, because AppShell renders
// NavSections twice — the desktop rail and the mobile drawer — and per-render state behind one storage key
// would desync: the rail stays mounted while the drawer is open, so a drawer
// toggle would write localStorage the rail never reads back.
export interface GroupState {
  isCollapsed: (key: string, fallback: boolean) => boolean;
  toggle: (key: string, fallback: boolean) => void;
}

export function NavSections({
  sections,
  collapsed,
  groupState,
  onNavigate,
  className,
}: {
  sections: AppShellNavSection[];
  collapsed: boolean;
  groupState: GroupState;
  onNavigate?: () => void;
  className?: string;
}) {
  const { pathname } = useRouter();
  return (
    <NavPathnameContext.Provider value={pathname}>
      <nav
        className={cn(
          "flex flex-col gap-0.5",
          collapsed ? "px-2" : "px-density-2",
          className,
        )}
      >
        {sections.map((section, index) => (
          <NavSection
            key={section.label ?? `section-${index}`}
            section={section}
            collapsed={collapsed}
            groupState={groupState}
            {...(onNavigate ? { onNavigate } : {})}
          />
        ))}
      </nav>
    </NavPathnameContext.Provider>
  );
}

type NavChild =
  | { kind: "item"; key: string; item: AppShellNavItem }
  | { kind: "group"; key: string; group: AppShellNavGroup };

// orderedNavChildren interleaves a parent's items and groups per its `order`.
// `first` is the default for children `order` leaves out: the list variant has
// always shown items before groups, the tree variant groups before items.
function orderedNavChildren(
  parent: { items?: AppShellNavItem[]; groups?: AppShellNavGroup[]; order?: string[] },
  first: "items" | "groups",
): NavChild[] {
  const items = (parent.items ?? []).map((item): NavChild => ({ kind: "item", key: item.key, item }));
  const groups = (parent.groups ?? []).map((group): NavChild => ({ kind: "group", key: group.key, group }));
  return resolveNavOrder(first === "items" ? [...items, ...groups] : [...groups, ...items], parent.order);
}

function NavSection({
  section,
  collapsed,
  groupState,
  onNavigate,
}: {
  section: AppShellNavSection;
  collapsed: boolean;
  groupState: GroupState;
  onNavigate?: () => void;
}) {
  const { renderLink } = useRouter();
  // A collapsed rail shows icons with no folder rows, so there is nothing
  // legible to aim a drop at — the rail must be expanded to rearrange it.
  const dragState = useNavDrag(collapsed ? undefined : section.drag);
  const rootDrop = dragState.props({
    drop: { key: section.drag?.rootKey ?? "", kind: "section" },
  });
  if (section.collapsible && !section.label) {
    throw new Error("AppShell nav section is collapsible but has no label to toggle");
  }
  const sectionKey = `section:${section.label}`;
  const sectionFallback = section.defaultCollapsed ?? false;
  const folded =
    Boolean(section.collapsible) &&
    !collapsed &&
    !section.forceExpanded &&
    groupState.isCollapsed(sectionKey, sectionFallback);
  return (
    <div
      className={cn("flex flex-col", rootDrop && NAV_DRAG_ZONE_CLASS)}
      {...rootDrop}
    >
      {section.label &&
        (collapsed ? (
          <div className="mx-2 mb-1 mt-3 border-t border-sidebar-border first:mt-1" />
        ) : section.collapsible ? (
          <button
            type="button"
            onClick={() => groupState.toggle(sectionKey, sectionFallback)}
            aria-expanded={!folded}
            className="mb-0.5 mt-3 flex items-center gap-1 rounded-md px-density-2 py-0.5 text-left text-[10px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/55 transition-colors first:mt-1 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <span className="flex-1 truncate">{section.label}</span>
            {folded ? (
              <UiChevronRight aria-hidden className="size-3 shrink-0" />
            ) : (
              <UiChevronDown aria-hidden className="size-3 shrink-0" />
            )}
          </button>
        ) : (
          <div className="mb-0.5 mt-3 px-density-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-sidebar-foreground/55 first:mt-1">
            {section.label}
          </div>
        ))}
      {folded ? null : section.variant === "tree" && !collapsed ? <NavTree section={section} groupState={groupState} dragState={dragState}
        renderItem={(item, options) => <NavItemRow item={item} collapsed={false} renderLink={renderLink}
          {...(options.drag ? { dragState } : {})} {...(onNavigate ? { onNavigate } : {})} />} /> : <>
      {orderedNavChildren(section, section.variant === "tree" ? "groups" : "items").map((child) =>
        child.kind === "item" ? (
          <NavItemRow
            key={`item:${child.key}`}
            item={child.item}
            collapsed={collapsed}
            renderLink={renderLink}
            dragState={dragState}
            {...(onNavigate ? { onNavigate } : {})}
          />
        ) : // A collapsed rail has no room for group headings, so the whole
        // subtree flattens into the icon strip rather than hiding behind
        // toggles the user cannot see.
        collapsed ? (
          flattenGroup(child.group).map((item) => (
            <NavItemRow
              key={`item:${item.key}`}
              item={item}
              collapsed
              renderLink={renderLink}
              dragState={dragState}
              {...(onNavigate ? { onNavigate } : {})}
            />
          ))
        ) : (
          <NavGroupRows
            key={`group:${child.key}`}
            group={child.group}
            renderLink={renderLink}
            groupState={groupState}
            dragState={dragState}
            {...(onNavigate ? { onNavigate } : {})}
          />
        ),
      )}
      </>}
    </div>
  );
}

// flattenGroup collects every destination in a group's subtree — its own row
// (when it has one), then its items and nested groups in the group's `order`.
function flattenGroup(group: AppShellNavGroup): AppShellNavItem[] {
  return [
    ...(group.item ? [group.item] : []),
    ...orderedNavChildren(group, "items").flatMap((child) =>
      child.kind === "item" ? [child.item] : flattenGroup(child.group),
    ),
  ];
}

function NavGroupRows({
  group,
  renderLink,
  groupState,
  dragState,
  onNavigate,
}: {
  group: AppShellNavGroup;
  renderLink: RenderLink;
  groupState: GroupState;
  dragState: NavDragState;
  onNavigate?: () => void;
}) {
  const [contextTarget, setContextTarget] = useState<HTMLElement | null>(null);
  const hasChildren = group.items.length > 0 || (group.groups?.length ?? 0) > 0;
  const folder = { key: group.key, kind: "group" } as const;
  const folderDrag = dragState.props({ drag: folder, drop: folder });
  const leafFolderDrag = group.item
    ? dragState.props({
        drag: { key: group.item.key, kind: "item" },
        drop: folder,
      })
    : undefined;
  const fallback = group.defaultCollapsed ?? false;
  const collapsed =
    !group.forceExpanded && groupState.isCollapsed(group.key, fallback);
  const toggle = () => groupState.toggle(group.key, fallback);
  const Chevron = collapsed ? UiChevronRight : UiChevronDown;
  const chevron = (
    <Chevron aria-hidden className="size-3.5 shrink-0 opacity-60" />
  );
  const groupIcon = group.icon && (
    <span className="flex h-4 w-4 shrink-0 items-center justify-center">
      <Icon
        {...(typeof group.icon === "string"
          ? { name: group.icon }
          : { icon: group.icon })}
      />
    </span>
  );
  if (!hasChildren && !group.item) {
    return (
      <>
        <div
          ref={setContextTarget}
          className={cn(
            "flex items-center gap-2.5 rounded-md px-density-2 py-1.5 text-[13px] text-sidebar-foreground",
            folderDrag && NAV_DRAG_ROW_CLASS,
          )}
          {...folderDrag}
        >
          {groupIcon}
          <span className="flex-1 truncate text-left">{group.label}</span>
          {group.badge}
        </div>
        {group.contextMenu && (
          <ContextMenu
            contextTarget={contextTarget}
            menuLabel={group.contextMenuLabel ?? `${group.label} actions`}
            menuItems={group.contextMenu}
          />
        )}
      </>
    );
  }
  if (!hasChildren && group.item) {
    return (
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <NavItemRow
            item={group.item}
            collapsed={false}
            renderLink={renderLink}
            dragState={dragState}
            {...(onNavigate ? { onNavigate } : {})}
          />
        </div>
        {group.badge}
      </div>
    );
  }
  return (
    <div className="flex flex-col">
      {group.item ? (
        // Folder AND leaf: the link and the disclosure are siblings. Nesting a
        // button inside the anchor would be invalid DOM and would make the
        // click target ambiguous.
        <div
          ref={setContextTarget}
          className={cn(
            "group/nav flex items-center gap-1 rounded-md",
            !collapsed && "bg-sidebar-accent/50",
            leafFolderDrag && NAV_DRAG_ROW_CLASS,
          )}
          {...leafFolderDrag}
        >
          <div className="min-w-0 flex-1">
            {/* The row's drag lives on this container, not the link: the same
                row is dragged as the leaf and dropped on as the folder. */}
            <NavItemRow
              item={group.item}
              collapsed={false}
              renderLink={renderLink}
              {...(onNavigate ? { onNavigate } : {})}
            />
          </div>
          {group.badge}
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            aria-label={`${collapsed ? "Expand" : "Collapse"} ${group.label}`}
            className="shrink-0 rounded-md px-1.5 py-1.5 text-sidebar-foreground/55 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            {chevron}
          </button>
          {group.contextMenu && (
            <ContextMenu
              contextTarget={contextTarget}
              menuLabel={
                group.contextMenuLabel ?? `${group.label} folder actions`
              }
              menuItems={group.contextMenu}
            />
          )}
        </div>
      ) : (
        <>
          <button
            ref={setContextTarget}
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-density-2 py-1.5 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              "text-left text-[13px] text-sidebar-foreground",
              !collapsed && "bg-sidebar-accent/50",
              folderDrag && NAV_DRAG_ROW_CLASS,
            )}
            {...folderDrag}
          >
            {groupIcon}
            <span className="flex-1 truncate text-left">{group.label}</span>
            {group.badge}
            {chevron}
          </button>
          {group.contextMenu && (
            <ContextMenu
              contextTarget={contextTarget}
              menuLabel={group.contextMenuLabel ?? `${group.label} actions`}
              menuItems={group.contextMenu}
            />
          )}
        </>
      )}
      {!collapsed && (
        <div className="ml-4 mt-0.5 flex flex-col gap-0.5">
          {orderedNavChildren(group, "items").map((child) =>
            child.kind === "item" ? (
              <NavItemRow
                key={`item:${child.key}`}
                item={child.item}
                collapsed={false}
                renderLink={renderLink}
                dragState={dragState}
                {...(onNavigate ? { onNavigate } : {})}
              />
            ) : (
              <NavGroupRows
                key={`group:${child.key}`}
                group={child.group}
                renderLink={renderLink}
                groupState={groupState}
                dragState={dragState}
                {...(onNavigate ? { onNavigate } : {})}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}

function NavItemRow({
  item,
  collapsed,
  renderLink,
  dragState,
  onNavigate,
}: {
  item: AppShellNavItem;
  collapsed: boolean;
  renderLink: RenderLink;
  /** Omitted where an ancestor row owns this item's drag (a folder-and-leaf). */
  dragState?: NavDragState;
  onNavigate?: () => void;
}) {
  const [contextTarget, setContextTarget] = useState<HTMLElement | null>(null);
  const target = { key: item.key, kind: "item" } as const;
  const dragProps = dragState?.props({ drag: target, drop: target });
  const active = isNavItemActive(item, useNavPathname());
  const className = cn(
    "flex w-full items-center gap-2.5 rounded-md px-density-2 py-1.5 text-left text-[13px] text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
    collapsed && "justify-center px-0",
    active && "bg-sidebar-accent font-medium text-sidebar-primary",
  );
  const children: ReactNode = (
    <>
      {item.icon && (
        <span className="flex h-4 w-4 shrink-0 items-center justify-center">
          <Icon
            {...(typeof item.icon === "string"
              ? { name: item.icon }
              : { icon: item.icon })}
          />
        </span>
      )}
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {!collapsed && item.badge}
    </>
  );
  const title =
    collapsed && typeof item.label === "string" ? item.label : undefined;

  if (item.external) {
    const externalLink = (
      <a
        href={item.to}
        className={className}
        title={title}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        {children}
      </a>
    );
    if (!item.contextMenu && !dragProps) return externalLink;
    return (
      <div
        ref={setContextTarget}
        className={cn("w-full", dragProps && NAV_DRAG_ROW_CLASS)}
        {...dragProps}
      >
        {externalLink}
        {item.contextMenu && (
          <ContextMenu
            contextTarget={contextTarget}
            menuLabel={item.contextMenuLabel ?? `${String(item.label)} actions`}
            menuItems={item.contextMenu}
          />
        )}
      </div>
    );
  }
  const link = renderLink({
    key: item.key,
    to: item.to,
    className,
    children,
    ...(title ? { title } : {}),
  });

  if (!onNavigate && !item.contextMenu && !dragProps) return link;
  return (
    <div
      ref={item.contextMenu ? setContextTarget : undefined}
      className={cn("w-full", dragProps && NAV_DRAG_ROW_CLASS)}
      {...(onNavigate ? { onClick: onNavigate } : {})}
      {...dragProps}
    >
      {link}
      {item.contextMenu && (
        <ContextMenu
          contextTarget={contextTarget}
          menuLabel={item.contextMenuLabel ?? `${String(item.label)} actions`}
          menuItems={item.contextMenu}
        />
      )}
    </div>
  );
}
