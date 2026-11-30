// Node adapters let a host plug domain-specific rendering into the test runner
// without forking it. An adapter claims nodes via `match` and contributes how
// they render in each surface (tree row, detail body, detail tabs, header
// actions). The registry resolves the first matching adapter per surface;
// surfaces with no match fall back to the runner's built-in default rendering.
//
// This formalizes the wrapper-with-an-if-chain pattern hosts use today (e.g.
// a ResultDetailPane fall-through over domain panels + tab providers + per-step
// actions) into a registered, composable contract.

import type { ReactNode } from "react";
import type { Test } from "./types";
import type { TestRunnerContext } from "./context";
import { mergeCopySections, type CopySections, type MergedCopySections } from "./copy";
import { testAttemptViews } from "./attempts";

export type AdapterContext = {
  node: Test;
  runner: TestRunnerContext;
};

export type DetailTab = {
  id: string;
  label: string;
  render: () => ReactNode;
};

export type DetailAttempt = { id: number; status: string; durationMs?: number; node: Test };

export type TestNodeAdapter = {
  /** Stable identifier, used as a React key and for debugging. */
  id: string;
  /** Claim the node. The first registered adapter to return true wins per surface. */
  match: (node: Test, runner: TestRunnerContext) => boolean;
  /**
   * Children shown in the navigation tree; results and status rollups stay intact.
   * Return [] to render a node as a leaf. Without a matching hook, uses node.children.
   * @example { id: "setup-leaf", match: node => node.name === "setup", treeChildren: () => [] }
   */
  treeChildren?: (c: AdapterContext) => Test[] | undefined;
  /**
   * Replace the framework icon for the node — return any node, or null to fall
   * back to the built-in tool mark (`TEST_TOOLS`). For a tool the catalog
   * lacks, prefer adding it to `TEST_TOOLS` so every surface shows it.
   */
  renderFrameworkIcon?: (c: AdapterContext) => ReactNode;
  /** Extra decoration rendered between the framework icon and the node name. */
  renderRowLeading?: (c: AdapterContext) => ReactNode;
  /**
   * The tree row's text in place of the humanized node name, e.g. a step name
   * without the kind prefix a `renderRowLeading` icon already shows. Return
   * undefined to keep the default. The node's name is unchanged everywhere else.
   */
  rowLabel?: (c: AdapterContext) => string | undefined;
  /**
   * Extra content inside the detail header's framework badge, after the
   * framework name (e.g. how the node ran). Return null to show the name alone.
   */
  frameworkBadge?: (c: AdapterContext) => ReactNode;
  /** Primary detail body for the node, replacing the default panel body. */
  renderDetail?: (c: AdapterContext) => ReactNode;
  /** Extra detail tabs, merged (in registration order) across all matching adapters. */
  detailTabs?: (c: AdapterContext) => DetailTab[];
  /** Stored attempt views for the header chooser; tree and run totals remain step-level. */
  detailAttempts?: (c: AdapterContext) => DetailAttempt[];
  /** Node-scoped action buttons rendered in the detail header. */
  nodeActions?: (c: AdapterContext) => ReactNode;
  /**
   * Domain facts, brief sections and menu items for the header's "Copy details"
   * button, merged (in registration order) across all matching adapters on top
   * of the generic sections every node gets.
   */
  copy?: (c: AdapterContext) => CopySections;
  /**
   * Whether `renderDetail` owns its own full-height scroll container. When
   * false (the default for custom bodies), the panel wraps it in a scroll
   * region. The built-in default body owns its scroll.
   */
  ownsScroll?: (c: AdapterContext) => boolean;
};

/**
 * Ordered set of node adapters. First match wins per surface; `detailTabs` and
 * `copy` are the exceptions — they merge across every matching adapter so
 * independent adapters can each contribute a tab or a copy section.
 */
export class TestNodeAdapterRegistry {
  readonly adapters: TestNodeAdapter[];

  constructor(adapters: TestNodeAdapter[] = []) {
    this.adapters = adapters;
  }

  private firstWith(
    node: Test,
    runner: TestRunnerContext,
    has: (a: TestNodeAdapter) => boolean,
  ): TestNodeAdapter | null {
    for (const a of this.adapters) {
      if (has(a) && a.match(node, runner)) return a;
    }
    return null;
  }

  /** Adapter whose `renderDetail` should drive the body, or null for the default. */
  resolveDetail(node: Test, runner: TestRunnerContext): TestNodeAdapter | null {
    return this.firstWith(node, runner, (a) => !!a.renderDetail);
  }

  resolveRowLeading(node: Test, runner: TestRunnerContext): TestNodeAdapter | null {
    return this.firstWith(node, runner, (a) => !!a.renderRowLeading);
  }

  /** The first matching adapter's `rowLabel`, or undefined for the default name. */
  resolveRowLabel(node: Test, runner: TestRunnerContext): string | undefined {
    return this.firstWith(node, runner, (a) => !!a.rowLabel)?.rowLabel?.({ node, runner });
  }

  /** The first matching adapter's `frameworkBadge` content, or null for the name alone. */
  resolveFrameworkBadge(node: Test, runner: TestRunnerContext): ReactNode {
    return this.firstWith(node, runner, (a) => !!a.frameworkBadge)?.frameworkBadge?.({ node, runner }) ?? null;
  }

  resolveFrameworkIcon(node: Test, runner: TestRunnerContext): TestNodeAdapter | null {
    return this.firstWith(node, runner, (a) => !!a.renderFrameworkIcon);
  }

  resolveActions(node: Test, runner: TestRunnerContext): TestNodeAdapter | null {
    return this.firstWith(node, runner, (a) => !!a.nodeActions);
  }

  resolveTreeChildren(node: Test, runner: TestRunnerContext): Test[] | undefined {
    const adapter = this.firstWith(node, runner, (a) => !!a.treeChildren);
    return adapter?.treeChildren ? adapter.treeChildren({ node, runner }) : node.children;
  }

  /**
   * Attempts for the header chooser: the first matching adapter's
   * `detailAttempts`, else the node's own `attempts` (the built-in default,
   * which always sits behind the registered adapters).
   */
  resolveAttempts(node: Test, runner: TestRunnerContext): DetailAttempt[] {
    const adapted = this.firstWith(node, runner, (a) => !!a.detailAttempts)?.detailAttempts?.({ node, runner });
    if (adapted && adapted.length > 0) return adapted;
    return testAttemptViews(node);
  }

  /** Merge `detailTabs` from every matching adapter, de-duplicated by tab id. */
  resolveTabs(node: Test, runner: TestRunnerContext): DetailTab[] {
    const ctx: AdapterContext = { node, runner };
    const seen = new Set<string>();
    const tabs: DetailTab[] = [];
    for (const a of this.adapters) {
      if (!a.detailTabs || !a.match(node, runner)) continue;
      for (const tab of a.detailTabs(ctx)) {
        if (seen.has(tab.id)) continue;
        seen.add(tab.id);
        tabs.push(tab);
      }
    }
    return tabs;
  }

  /**
   * Merge `copy` sections from every matching adapter, de-duplicated by fact
   * label, section title and item label — the first contributor wins.
   */
  resolveCopy(node: Test, runner: TestRunnerContext): MergedCopySections {
    const ctx: AdapterContext = { node, runner };
    return mergeCopySections(
      this.adapters.flatMap((a) => (a.copy && a.match(node, runner) ? [a.copy(ctx)] : [])),
    );
  }

  /** True when the resolved detail adapter owns its own scroll region. */
  ownsScroll(node: Test, runner: TestRunnerContext): boolean {
    const a = this.resolveDetail(node, runner);
    if (!a?.ownsScroll) return false;
    return a.ownsScroll({ node, runner });
  }
}

export function createTestRunnerRegistry(
  adapters: TestNodeAdapter[] = [],
): TestNodeAdapterRegistry {
  return new TestNodeAdapterRegistry(adapters);
}
