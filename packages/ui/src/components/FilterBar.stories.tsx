import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Icon } from "../data/Icon";
import { matchesTreeSelection } from "../lib/path-tree";
import {
  UiCalendar,
  UiCloud,
  UiDatabase,
  UiNamespace,
  UiPulse,
  UiRefresh,
  UiServer,
  UiTag,
  UiTimer,
  UiUser,
} from "../icons";
import {
  FilterBar,
  type FilterBarDurationValue,
  type FilterBarFilter,
  type FilterBarLookupOption,
  type FilterBarNumberValue,
  type FilterBarProps,
  type FilterTreeNode,
} from "./FilterBar";
import {
  applyFilterExtensions,
  type FilterExtension,
} from "./filter-bar-utils";

type FilterBarShowcaseProps = Pick<
  FilterBarProps,
  "autoSubmit" | "applyLabel" | "overflowMode" | "isPending" | "variant"
>;

function FilterBarShowcase(overrides: FilterBarShowcaseProps = {}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Record<string, "include" | "exclude">>({
    healthy: "include",
  });
  const [owner, setOwner] = useState("");
  const [namespace, setNamespace] = useState("");
  const [cluster, setCluster] = useState("");
  const [component, setComponent] = useState("");
  const [restarts, setRestarts] = useState<FilterBarNumberValue>({
    min: "1",
    max: "5",
  });
  const [latency, setLatency] = useState<FilterBarDurationValue>({
    min: "500",
    minOperator: ">",
    minUnit: "ms",
    max: "2",
    maxOperator: "<=",
    maxUnit: "s",
  });
  const [timeFrom, setTimeFrom] = useState("now-24h");
  const [timeTo, setTimeTo] = useState("now");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const filters: FilterBarFilter[] = [
    {
      key: "status",
      kind: "multi",
      label: "Status",
      value: status,
      onChange: setStatus,
      options: [
        { value: "healthy", label: "Healthy" },
        { value: "degraded", label: "Degraded" },
        { value: "pending", label: "Pending" },
      ],
    },
    {
      key: "owner",
      kind: "text",
      label: "Owner",
      value: owner,
      onChange: setOwner,
      placeholder: "platform",
      description: "Team that owns the resource",
    },
    {
      key: "namespace",
      kind: "text",
      label: "Namespace",
      value: namespace,
      onChange: setNamespace,
      placeholder: "prod",
    },
    {
      key: "cluster",
      kind: "text",
      label: "Cluster",
      value: cluster,
      onChange: setCluster,
      placeholder: "eu-1",
    },
    {
      key: "component",
      kind: "text",
      label: "Component",
      value: component,
      onChange: setComponent,
      placeholder: "api",
    },
    {
      key: "restarts",
      kind: "number",
      label: "Restarts",
      value: restarts,
      domainMin: 0,
      domainMax: 6,
      step: 1,
      onChange: (next) => setRestarts(next),
    },
    {
      key: "latency",
      kind: "duration",
      label: "Latency",
      value: latency,
      unit: "ms",
      onChange: setLatency,
    },
  ];

  return (
    <FilterBar
      search={{
        value: search,
        onChange: setSearch,
        placeholder: "Search traces…",
      }}
      filters={filters}
      timeRange={{
        from: timeFrom,
        to: timeTo,
        onApply: (from, to) => {
          setTimeFrom(from);
          setTimeTo(to);
        },
      }}
      dateRange={{
        from: dateFrom,
        to: dateTo,
        onApply: (from, to) => {
          setDateFrom(from);
          setDateTo(to);
        },
      }}
      onApply={() => undefined}
      trailing={
        <span className="text-xs text-muted-foreground">
          {search || "Idle"}
        </span>
      }
      {...overrides}
    />
  );
}

function FilterBarPlayground(args: FilterBarShowcaseProps) {
  return <FilterBarShowcase {...args} />;
}

const PAGE_TREE: FilterTreeNode[] = [
  {
    key: "acme",
    label: "Acme",
    children: [
      {
        key: "acme/billing",
        label: "Billing",
        children: [
          { key: "acme/billing/invoices", label: "Invoices" },
          { key: "acme/billing/payments", label: "Payments" },
        ],
      },
      { key: "acme/support", label: "Support" },
    ],
  },
  {
    key: "globex",
    label: "Globex",
    children: [{ key: "globex/overview", label: "Overview" }],
  },
];

function TreeFilterShowcase() {
  const [pages, setPages] = useState<Record<string, "include" | "exclude">>({
    acme: "include",
    "acme/billing/payments": "exclude",
  });
  const sample = [
    "acme/billing/invoices",
    "acme/billing/payments",
    "acme/support",
    "globex/overview",
  ];
  return (
    <div className="space-y-3">
      <FilterBar
        filters={[
          {
            key: "pages",
            kind: "tree",
            label: "Pages",
            value: pages,
            nodes: PAGE_TREE,
            onChange: setPages,
          },
        ]}
      />
      <ul className="text-xs" aria-label="Matching pages">
        {sample
          .filter((path) => matchesTreeSelection(path, pages))
          .map((path) => (
            <li key={path} className="font-mono">
              {path}
            </li>
          ))}
      </ul>
    </div>
  );
}

const meta = {
  title: "Components/FilterBar",
  component: FilterBar,
  render: () => <FilterBarShowcase />,
  args: {
    search: {
      value: "",
      onChange: () => undefined,
      placeholder: "Search traces...",
    },
    filters: [],
    autoSubmit: true,
    applyLabel: "Apply",
    isPending: false,
    overflowMode: "responsive",
  },
  argTypes: {
    autoSubmit: {
      control: "boolean",
      description:
        "When true, debounced fields submit live. When false, edits are staged and an Apply button is shown.",
      table: { category: "Behavior", defaultValue: { summary: "true" } },
    },
    overflowMode: {
      control: "inline-radio",
      options: ["responsive", "wrap"],
      description:
        "`responsive` moves hidden filters into an anchored popover on desktop and a full-page filter view on mobile; `wrap` lets them wrap to the next line.",
      table: { category: "Layout", defaultValue: { summary: "responsive" } },
    },
    variant: {
      control: "inline-radio",
      options: ["inline", "menu"],
      description:
        "`inline` lays the filters out in the bar. `menu` collapses them into one Filter dropdown: filters are listed on the left and the picked filter's value editor opens on the right.",
      table: { category: "Layout", defaultValue: { summary: "inline" } },
    },
    applyLabel: {
      control: "text",
      description:
        "Label for the Apply button (only shown when `autoSubmit` is false).",
      table: { category: "Behavior", defaultValue: { summary: "Apply" } },
    },
    isPending: {
      control: "boolean",
      description: "Shows a pending state on the Apply button.",
      table: { category: "Behavior" },
    },
    search: { control: false, table: { category: "Controls" } },
    filters: { control: false, table: { category: "Controls" } },
    timeRange: { control: false, table: { category: "Controls" } },
    dateRange: { control: false, table: { category: "Controls" } },
    onApply: { control: false, table: { category: "Events" } },
  },
  parameters: {
    docs: {
      description: {
        component: [
          "Responsive filter toolbar for search, typed filters, tri-state include/exclude comboboxes, lookup fields, and date/time ranges.",
          "",
          "**Composition**",
          "- `search` renders the leading search input.",
          "- `filters` is an array of typed descriptors — including `text`, bounded `number`, unit-aware `duration`, `multi` (a tristate combobox whose options cycle include/exclude), and lookup controls — each fully controlled via its own `value`/`onChange`.",
          "- `timeRange`/`dateRange` add range pickers; `leading`/`trailing`/`children` inject custom content.",
          "",
          "**Submit modes**",
          "- `autoSubmit` (default) debounces field edits upstream for live filtering, as used in trace/log views.",
          "- Set `autoSubmit={false}` to stage edits locally and fire one request from the Apply button (`onApply`).",
          "",
          "**Overflow**",
          '- `overflowMode="responsive"` collapses filters that don\'t fit into an anchored desktop popover or a full-page mobile filter view; `"wrap"` lets them wrap.',
          "",
          "**Usage**",
          "```tsx",
          "<FilterBar",
          "  search={{ value: search, onChange: setSearch }}",
          '  filters={[{ key: "status", kind: "multi", label: "Status", value, onChange, options }]}',
          "  timeRange={{ from, to, onApply }}",
          "/>",
          "```",
          "",
          "Filters and ranges are objects wired to local state, so they aren't editable from the controls panel. The **Playground** exposes the scalar layout/submit props (`autoSubmit`, `overflowMode`, `applyLabel`, `isPending`).",
        ].join("\n"),
      },
    },
  },
} satisfies Meta<typeof FilterBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const SERVICE_CATALOG = [
  "api-gateway",
  "auth",
  "billing",
  "checkout",
  "orders",
  "payments",
  "search",
  "web",
  "worker",
];
const REMOTE_SEARCH_DELAY_MS = 400;

// Stands in for a server round trip: the debounced query resolves to matches
// after a delay, and the consumer feeds them back through `options`.
function useRemoteServiceSearch() {
  const [options, setOptions] = useState<FilterBarLookupOption[]>([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onSearch = (query: string) => {
    clearTimeout(timer.current);
    setLoading(true);
    timer.current = setTimeout(() => {
      setOptions(
        SERVICE_CATALOG.filter((name) => name.includes(query.toLowerCase())).map(
          (name) => ({ value: name, label: name }),
        ),
      );
      setLoading(false);
    }, REMOTE_SEARCH_DELAY_MS);
  };
  return { options, loading, onSearch };
}

function MenuVariantShowcase() {
  const [status, setStatus] = useState<Record<string, "include" | "exclude">>({});
  const [owner, setOwner] = useState("");
  const [namespace, setNamespace] = useState("");
  const [service, setService] = useState<string[]>([]);
  const [dependency, setDependency] = useState("");
  const [created, setCreated] = useState({ from: "", to: "" });
  const [restarts, setRestarts] = useState<FilterBarNumberValue>({});
  const [latency, setLatency] = useState<FilterBarDurationValue>({
    min: "500",
    minOperator: ">",
    minUnit: "ms",
  });
  const services = useRemoteServiceSearch();
  const dependencies = useRemoteServiceSearch();

  const filters: FilterBarFilter[] = [
    {
      key: "status",
      kind: "multi",
      label: "Status",
      icon: <Icon icon={UiPulse} />,
      value: status,
      onChange: setStatus,
      options: [
        { value: "healthy", label: "Healthy" },
        { value: "degraded", label: "Degraded" },
        { value: "pending", label: "Pending" },
      ],
    },
    {
      key: "owner",
      kind: "text",
      label: "Owner",
      icon: <Icon icon={UiUser} />,
      description: "Team that owns the resource",
      value: owner,
      onChange: setOwner,
      placeholder: "platform",
    },
    {
      key: "namespace",
      kind: "lookup",
      label: "Namespace",
      icon: <Icon icon={UiNamespace} />,
      value: namespace,
      onChange: setNamespace,
      options: NAMESPACE_OPTIONS,
      placeholder: "Pick a namespace",
    },
    {
      key: "service",
      kind: "lookup-multi",
      label: "Services",
      icon: <Icon icon={UiServer} />,
      description: "Type to search every service on the server",
      value: service,
      onChange: setService,
      options: services.options,
      onSearch: services.onSearch,
      loading: services.loading,
      placeholder: "Search services…",
    },
    {
      key: "dependency",
      kind: "lookup",
      label: "Depends on",
      icon: <Icon icon={UiDatabase} />,
      description: "Single value, searched on the server as you type",
      value: dependency,
      onChange: setDependency,
      options: dependencies.options,
      onSearch: dependencies.onSearch,
      loading: dependencies.loading,
      placeholder: "Search services…",
    },
    {
      key: "created",
      kind: "date-range",
      label: "Created",
      icon: <Icon icon={UiCalendar} />,
      from: created.from,
      to: created.to,
      onApply: (from, to) => setCreated({ from, to }),
    },
    {
      key: "restarts",
      kind: "number",
      label: "Restarts",
      icon: <Icon icon={UiRefresh} />,
      value: restarts,
      domainMin: 0,
      domainMax: 6,
      step: 1,
      onChange: setRestarts,
    },
    {
      key: "latency",
      kind: "duration",
      label: "Latency",
      icon: <Icon icon={UiTimer} />,
      value: latency,
      unit: "ms",
      onChange: setLatency,
    },
  ];

  return <FilterBar variant="menu" filters={filters} />;
}

/**
 * `variant="menu"`: every filter lives behind one Filter dropdown. Pick a filter on the left; its value editor opens on the right.
 * Lookups show their option list as the right column itself. Edits are staged until Apply; closing the menu discards them.
 * Each filter carries an icon, and the kinds on show include a static lookup, two lookups with remote typeahead
 * (`onSearch` + `loading`), a date range and a duration.
 */
export const MenuVariant: Story = {
  render: () => <MenuVariantShowcase />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Filter" }));
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(await body.findByRole("tab", { name: /Owner/ }));
    await expect(
      within(body.getByRole("tabpanel")).getByLabelText("Owner"),
    ).toBeInTheDocument();
    await userEvent.click(body.getByRole("tab", { name: /Services/ }));
    const search = within(body.getByRole("tabpanel")).getByRole("combobox");
    await userEvent.type(search, "pay");
    await expect(await body.findByText("payments")).toBeInTheDocument();
  },
};

// Icons keyed by filter name. A FilterExtension stamps these onto each lookup so
// FilterBar itself stays domain-agnostic — the consumer owns the icon mapping.
const ENTITY_ICONS: Record<string, ReactNode> = {
  namespace: <Icon icon={UiNamespace} />,
  cluster: <Icon icon={UiCloud} />,
  database: <Icon icon={UiDatabase} />,
  service: <Icon icon={UiServer} />,
  label: <Icon icon={UiTag} />,
};

const withEntityIcons: FilterExtension = (filter) => {
  const icon = ENTITY_ICONS[filter.key];
  return icon ? { ...filter, icon } : filter;
};

const NAMESPACE_OPTIONS = [
  { value: "default", label: "default" },
  { value: "kube-system", label: "kube-system" },
  { value: "monitoring", label: "monitoring" },
  { value: "platform", label: "platform" },
];
const CLUSTER_OPTIONS = [
  { value: "prod-eu-1", label: "prod-eu-1" },
  { value: "prod-us-1", label: "prod-us-1" },
  { value: "staging-eu-1", label: "staging-eu-1" },
];
const DATABASE_OPTIONS = [
  { value: "orders", label: "orders" },
  { value: "billing", label: "billing" },
  { value: "analytics", label: "analytics" },
];
const SERVICE_OPTIONS = [
  { value: "api", label: "api" },
  { value: "web", label: "web" },
  { value: "worker", label: "worker" },
];

// withPlaceholder controls whether each lookup carries ghost text. The
// placeholder is shown only while the field is empty; selecting a value hides it
// (the input shows the selected option's label instead), so the two stories
// share one showcase and differ only by this flag.
function LookupExtensionShowcase({
  withPlaceholder,
  preselectCluster,
}: {
  withPlaceholder: boolean;
  preselectCluster?: boolean;
}) {
  const [namespace, setNamespace] = useState("");
  const [cluster, setCluster] = useState(preselectCluster ? "prod-eu-1" : "");
  const [database, setDatabase] = useState("");
  const [service, setService] = useState("");

  const placeholder = (label: string) =>
    withPlaceholder ? { placeholder: label } : {};

  const baseFilters: FilterBarFilter[] = [
    {
      key: "namespace",
      kind: "lookup",
      label: "Namespace",
      value: namespace,
      onChange: setNamespace,
      options: NAMESPACE_OPTIONS,
      ...placeholder("Namespace"),
    },
    {
      key: "cluster",
      kind: "lookup",
      label: "Cluster",
      value: cluster,
      onChange: setCluster,
      options: CLUSTER_OPTIONS,
      ...placeholder("Cluster"),
    },
    {
      key: "database",
      kind: "lookup",
      label: "Database",
      value: database,
      onChange: setDatabase,
      options: DATABASE_OPTIONS,
      ...placeholder("Database"),
    },
    {
      key: "service",
      kind: "lookup",
      label: "Service",
      value: service,
      onChange: setService,
      options: SERVICE_OPTIONS,
      ...placeholder("Service"),
    },
  ];

  const filters = baseFilters.map((filter) =>
    applyFilterExtensions(filter, [withEntityIcons]),
  );

  return <FilterBar filters={filters} onApply={() => undefined} />;
}

export const LookupIconsOnly: Story = {
  render: () => <LookupExtensionShowcase withPlaceholder={false} />,
  parameters: {
    docs: {
      description: {
        story:
          "Lookup filters decorated by a `FilterExtension` that stamps an entity icon keyed on each filter's name. With an `icon` present and no `placeholder`, the icon replaces the inline text label (the field name stays as tooltip + accessible name) and the field reads as an icon plus its selected value.",
      },
    },
  },
};

export const LookupIconsWithPlaceholder: Story = {
  render: () => <LookupExtensionShowcase withPlaceholder preselectCluster />,
  parameters: {
    docs: {
      description: {
        story:
          "Same icon-stamping extension, but each lookup also carries a `placeholder`. While a field is empty the placeholder shows as ghost text next to the icon; selecting a value hides the placeholder and shows the chosen option instead (here **Cluster** is pre-selected to contrast with the empty fields).",
      },
    },
  },
};

// Labels differ from values so the story shows typed label text committing the option's value.
const CUSTOM_VALUE_OPTIONS = [
  { value: "svc/api", label: "api" },
  { value: "svc/web", label: "web" },
  { value: "svc/worker", label: "worker" },
];

function LookupCustomValueShowcase() {
  const [service, setService] = useState("");
  return (
    <div className="grid gap-2">
      <FilterBar
        filters={[
          {
            key: "service",
            kind: "lookup",
            label: "Service",
            value: service,
            onChange: setService,
            options: CUSTOM_VALUE_OPTIONS,
            placeholder: "Service",
            allowCustomValue: true,
          },
        ]}
        onApply={() => undefined}
      />
      <p className="text-xs text-muted-foreground">
        Committed value: <code data-testid="committed-value">{service || "(none)"}</code>
      </p>
    </div>
  );
}

export const LookupAllowCustomValue: Story = {
  render: () => <LookupCustomValueShowcase />,
  parameters: {
    docs: {
      description: {
        story:
          "A `lookup` filter with `allowCustomValue: true` lets the operator commit text the options do not contain yet (for example a service that has not reported in). No \"Use …\" entry is offered for a single-value lookup: typed text is committed when the operator presses Enter or leaves the field. Text that equals an option's label (ignoring case) commits that option's value instead (`web` commits `svc/web`). Without the flag (the default) only listed options can be committed.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const input = canvas.getByLabelText("Service");
    await userEvent.click(input);
    await userEvent.type(input, "billing-new{Enter}");
    await expect(canvas.getByTestId("committed-value")).toHaveTextContent("billing-new");
    await userEvent.clear(input);
    await userEvent.type(input, "WEB{Enter}");
    await expect(canvas.getByTestId("committed-value")).toHaveTextContent("svc/web");
  },
};

export const TreeFilter: Story = {
  render: () => <TreeFilterShowcase />,
  parameters: {
    docs: {
      description: {
        story:
          "A `tree` filter picks hierarchical values with include/exclude on folders and leaves. A key on a folder stands for everything beneath it; `matchesTreeSelection(path, value)` applies that rule (the deepest selected ancestor-or-self wins), so **Payments** is carved out of the included **Acme** folder. The panel stays open across selections and opens already expanded to whatever is selected.",
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const matches = () =>
      canvas
        .getAllByRole("listitem")
        .map((item) => item.textContent);
    await expect(matches()).toEqual([
      "acme/billing/invoices",
      "acme/support",
    ]);

    await userEvent.click(canvas.getByRole("button", { name: "Pages" }));
    const body = within(document.body);
    // Opens expanded down to the excluded Payments leaf.
    await expect(await body.findByText("Payments")).toBeInTheDocument();

    // Neutralise the Acme include; the remaining Payments exclude now governs alone.
    const acmeInclude = (
      await body.findByRole("button", { name: "Acme" })
    ).querySelector('[data-tristate-region="include"]');
    await userEvent.click(acmeInclude as Element);

    await waitFor(() =>
      expect(matches()).toEqual([
        "acme/billing/invoices",
        "acme/support",
        "globex/overview",
      ]),
    );
    // closeOnSelect is false: the tree is still open.
    await expect(body.getByRole("tree")).toBeInTheDocument();
  },
};

export const Playground: Story = {
  render: (args) => (
    <FilterBarPlayground
      autoSubmit={args.autoSubmit}
      applyLabel={args.applyLabel}
      overflowMode={args.overflowMode}
      isPending={args.isPending}
    />
  ),
};
