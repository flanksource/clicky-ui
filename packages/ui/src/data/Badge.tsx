import {
  Children,
  isValidElement,
  type AnchorHTMLAttributes,
  type CSSProperties,
  type ReactNode,
} from "react";
import { type VariantProps } from "class-variance-authority";
import { cn } from "../lib/utils";
import { badgeVariants } from "./badge-variants";
import { Icon, type StaticIconComponent } from "./Icon";
import { InlineGlyph } from "./InlineGlyph";

type LegacyBadgeVariantProps = VariantProps<typeof badgeVariants>;

export type BadgeTone = NonNullable<LegacyBadgeVariantProps["tone"]>;
export type LegacyBadgeVariant = NonNullable<LegacyBadgeVariantProps["variant"]>;
export type BadgeSize = NonNullable<LegacyBadgeVariantProps["size"]>;
export type BadgeStatus = "success" | "error" | "warning" | "info";
export type BadgeShape = "pill" | "rounded" | "square";
export type BadgeTruncate = "prefix" | "suffix" | "arn" | "image" | "path" | "url" | "auto";
export type RichBadgeVariant = "status" | "metric" | "custom" | "outlined" | "label";
export type BadgeVariant = LegacyBadgeVariant | RichBadgeVariant;

const LEGACY_VARIANTS = new Set<LegacyBadgeVariant>(["soft", "solid", "outline"]);
const RICH_VARIANTS = new Set<RichBadgeVariant>([
  "status",
  "metric",
  "custom",
  "outlined",
  "label",
]);

type RichSizeClasses = {
  frame: string;
  segment: string;
  text: string;
  /** Icon width and height, as a CSS length. */
  icon: string;
  gap: string;
};

const RICH_SIZE_CLASSES: Record<BadgeSize, RichSizeClasses> = {
  xxs: {
    frame: "min-h-4",
    segment: "px-1.5 py-0.5",
    text: "text-[10px] leading-4",
    icon: "0.75rem",
    gap: "gap-1",
  },
  xs: {
    frame: "min-h-[18px]",
    segment: "px-2 py-0.5",
    text: "text-[11px] leading-4",
    icon: "0.875rem",
    gap: "gap-1",
  },
  sm: {
    frame: "min-h-5",
    segment: "px-2 py-0.5",
    text: "text-xs leading-4",
    icon: "0.875rem",
    gap: "gap-1.5",
  },
  md: {
    frame: "min-h-6",
    segment: "px-2.5 py-1",
    text: "text-sm leading-4",
    icon: "1rem",
    gap: "gap-1.5",
  },
  lg: {
    frame: "min-h-7",
    segment: "px-3 py-1.5",
    text: "text-base leading-5",
    icon: "1.25rem",
    gap: "gap-2",
  },
};

type ToneStyle = {
  soft: string;
  outlined: string;
};

const STATUS_STYLES: Record<BadgeStatus, ToneStyle> = {
  success: {
    soft: "bg-emerald-500/12 text-emerald-700 border-emerald-200 dark:text-emerald-300 dark:border-emerald-500/30",
    outlined: "bg-background text-emerald-700 border-emerald-300 dark:text-emerald-400 dark:border-emerald-500/40",
  },
  error: {
    soft: "bg-rose-500/12 text-rose-700 border-rose-200 dark:text-rose-300 dark:border-rose-500/30",
    outlined: "bg-background text-rose-700 border-rose-300 dark:text-rose-400 dark:border-rose-500/40",
  },
  warning: {
    soft: "bg-amber-400/15 text-amber-800 border-amber-200 dark:text-amber-300 dark:border-amber-500/30",
    outlined: "bg-background text-amber-800 border-amber-300 dark:text-amber-400 dark:border-amber-500/40",
  },
  info: {
    soft: "bg-sky-500/12 text-sky-700 border-sky-200 dark:text-sky-300 dark:border-sky-500/30",
    outlined: "bg-background text-sky-700 border-sky-300 dark:text-sky-400 dark:border-sky-500/40",
  },
};

export type BadgeProps = {
  /** Semantic color tone for legacy badge variants. */
  tone?: BadgeTone;
  /** Visual variant. Legacy variants are `soft`, `solid`, and `outline`; rich variants add structured label/value layouts. */
  variant?: BadgeVariant;
  /** Density-aware badge size. */
  size?: BadgeSize;
  /** Iconify name or imported icon component rendered before the label. */
  icon?: string | StaticIconComponent;
  /** Optional numeric count rendered as badge content. */
  count?: number;
  /** Fallback content for simple badges. */
  children?: ReactNode;
  /** Classes applied to the badge root. */
  className?: string;
  /** Status palette used by `variant="status"`. */
  status?: BadgeStatus;
  /** Label segment for structured label/value badges. */
  label?: ReactNode;
  /** Value segment for structured label/value badges. */
  value?: ReactNode;
  /** Custom background color or utility class. */
  color?: string;
  /** Custom text color or utility class. */
  textColor?: string;
  /** Custom border color or utility class. */
  borderColor?: string;
  /** Corner treatment for the badge frame. */
  shape?: BadgeShape;
  /** When set, renders the badge as a link. */
  href?: string;
  /** Link target for linked badges. */
  target?: AnchorHTMLAttributes<HTMLAnchorElement>["target"];
  /** Link rel attribute for linked badges. */
  rel?: string;
  /** Allows long label/value content to wrap instead of truncating. */
  wrap?: boolean;
  /** Maximum width before truncation; numbers are treated as character count. */
  maxWidth?: string | number;
  /** Truncation strategy for long values. */
  truncate?: BadgeTruncate;
  /** Copies the plain-text badge value when clicked. */
  clickToCopy?: boolean;
  /** Classes applied to the label segment. */
  labelClassName?: string;
  /** Classes applied to the value segment. */
  valueClassName?: string;
};

function isLegacyVariant(variant: BadgeVariant | undefined): variant is LegacyBadgeVariant {
  return variant != null && LEGACY_VARIANTS.has(variant as LegacyBadgeVariant);
}

function isCssColor(value: string | undefined): value is string {
  return value != null && /^(#|rgb|hsl|oklch|var\(|color\()/i.test(value);
}

function toneToStatus(tone: BadgeTone | undefined): BadgeStatus | undefined {
  switch (tone) {
    case "success":
      return "success";
    case "danger":
      return "error";
    case "warning":
      return "warning";
    case "info":
      return "info";
    default:
      return undefined;
  }
}

function getShapeClasses(shape: BadgeShape): string {
  switch (shape) {
    case "rounded":
      return "rounded-md";
    case "square":
      return "rounded-sm";
    default:
      return "rounded-full";
  }
}

function isRichVariant(variant: BadgeVariant | undefined): variant is RichBadgeVariant {
  return variant != null && RICH_VARIANTS.has(variant as RichBadgeVariant);
}

function applyColorValue(
  value: string | undefined,
  property: "backgroundColor" | "borderColor" | "color",
  style: CSSProperties,
  classes: string[],
) {
  if (value == null) return;
  if (isCssColor(value)) {
    (style as Record<"backgroundColor" | "borderColor" | "color", string | undefined>)[property] =
      value;
    return;
  }
  classes.push(value);
}

function normalizeMaxWidth(maxWidth: BadgeProps["maxWidth"]): string | undefined {
  if (maxWidth == null) return undefined;
  if (typeof maxWidth === "number") {
    return `${Math.max(1, Math.floor(maxWidth))}ch`;
  }
  return maxWidth;
}

function deriveCharacterBudget(maxWidth: BadgeProps["maxWidth"], fallback = 24): number {
  if (typeof maxWidth === "number" && Number.isFinite(maxWidth) && maxWidth > 0) {
    return Math.max(4, Math.floor(maxWidth));
  }

  if (typeof maxWidth === "string") {
    const trimmed = maxWidth.trim();
    const chMatch = trimmed.match(/^(\d+(?:\.\d+)?)ch$/i);
    if (chMatch) return Math.max(4, Math.floor(Number(chMatch[1])));
    const numericMatch = trimmed.match(/^(\d+(?:\.\d+)?)$/);
    if (numericMatch) return Math.max(4, Math.floor(Number(numericMatch[1])));
  }

  return fallback;
}

function shouldExposeFullTextTitle({
  maxWidth,
  truncate,
  wrap,
}: {
  maxWidth: BadgeProps["maxWidth"] | undefined;
  truncate: BadgeProps["truncate"] | undefined;
  wrap: BadgeProps["wrap"] | undefined;
}) {
  return maxWidth != null || truncate != null || wrap;
}

function toPlainText(node: ReactNode): string | null {
  if (node == null || typeof node === "boolean") return null;
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) {
    const pieces = Children.toArray(node).map(toPlainText);
    return pieces.every((piece) => piece != null) ? pieces.join("") : null;
  }
  if (isValidElement(node)) {
    return toPlainText((node.props as { children?: ReactNode }).children);
  }
  return null;
}

function truncateSuffix(text: string, budget: number): string {
  if (text.length <= budget) return text;
  if (budget <= 1) return "…";
  return `${text.slice(0, budget - 1)}…`;
}

function truncatePrefix(text: string, budget: number): string {
  if (text.length <= budget) return text;
  if (budget <= 1) return "…";
  return `…${text.slice(-(budget - 1))}`;
}

function truncateMiddle(text: string, budget: number): string {
  if (text.length <= budget) return text;
  if (budget <= 3) return truncateSuffix(text, budget);
  const available = budget - 1;
  const head = Math.max(1, Math.ceil(available / 2));
  const tail = Math.max(1, available - head);
  return `${text.slice(0, head)}…${text.slice(-tail)}`;
}

function truncateSegmentStart(text: string, budget: number): string {
  if (text.length <= budget) return text;
  if (budget <= 2) return truncateSuffix(text, budget);
  return `${text.slice(0, budget - 1)}…`;
}

function truncateSegmentEnd(text: string, budget: number): string {
  if (text.length <= budget) return text;
  if (budget <= 2) return truncatePrefix(text, budget);
  return `…${text.slice(-(budget - 1))}`;
}

function summarizeMiddlePathSegment(segment: string | undefined): string {
  if (segment == null || segment.length === 0) return "…";
  if (segment.length <= 2) return `${segment}…`;
  return `${segment[0]}…`;
}

function compressStructuredText(
  head: string,
  middle: string | undefined,
  tail: string,
  budget: number,
  separator: string,
) {
  const pieces = [head];
  if (middle) pieces.push(middle);
  pieces.push(tail);

  const preferred = pieces.join(separator);
  if (preferred.length <= budget) return preferred;

  const separatorCount = pieces.length - 1;
  const reserved = separator.length * separatorCount + (middle ? middle.length : 0);
  const available = Math.max(4, budget - reserved);
  const headBudget = Math.max(3, Math.min(head.length, Math.floor(available * 0.4)));
  const tailBudget = Math.max(4, available - headBudget);
  const compactHead = truncateSegmentStart(head, headBudget);
  const compactTail = truncateSegmentEnd(tail, tailBudget);
  const compactPieces = [compactHead];
  if (middle) compactPieces.push(middle);
  compactPieces.push(compactTail);
  const compact = compactPieces.join(separator);
  return compact.length <= budget ? compact : truncateMiddle(preferred, budget);
}

function getStructuredBudget(budget: number): number {
  return Math.max(budget, 32);
}

function truncatePath(text: string, budget: number): string {
  const smartBudget = getStructuredBudget(budget);
  const hasLeadingSlash = text.startsWith("/");
  const segments = text.split("/").filter(Boolean);
  if (segments.length < 2) return truncateMiddle(text, smartBudget);
  const head = `${hasLeadingSlash ? "/" : ""}${segments[0]}`;
  const tail = segments[segments.length - 1] ?? text;
  const middle =
    segments.length > 2 ? summarizeMiddlePathSegment(segments.slice(1, -1).join("/")) : undefined;
  return compressStructuredText(head, middle, tail, smartBudget, "/");
}

function truncateUrl(text: string, budget: number): string {
  const smartBudget = getStructuredBudget(budget);
  try {
    const url = new URL(text);
    const host = url.host;
    const pathSegments = url.pathname.split("/").filter(Boolean);
    if (pathSegments.length === 0) {
      if (host.length <= smartBudget) return host;
      return truncateMiddle(`${host}${url.search}${url.hash}`, smartBudget);
    }
    if (pathSegments.length === 1) {
      const singlePath = `${host}/${pathSegments[0] ?? host}`;
      if (singlePath.length <= smartBudget) return singlePath;
      const hostOnly = `${host}/…`;
      return hostOnly.length <= smartBudget ? hostOnly : truncateMiddle(singlePath, smartBudget);
    }
    const tail = pathSegments[pathSegments.length - 1] ?? host;
    const firstSegment = pathSegments[0] ?? "";
    const summarizedMiddle =
      pathSegments.length > 2
        ? summarizeMiddlePathSegment(pathSegments.slice(1, -1).join("/"))
        : undefined;
    const candidates = [
      [host, firstSegment, summarizedMiddle, tail].filter(Boolean).join("/"),
      `${host}/…/${tail}`,
      `${host}/…`,
    ];
    const candidate = candidates.find((entry) => entry.length <= smartBudget);
    return candidate ?? truncateMiddle(`${host}/${tail}`, smartBudget);
  } catch {
    return truncateMiddle(text, smartBudget);
  }
}

function isLikelyUrl(text: string): boolean {
  return /^[a-z][a-z\d+\-.]*:\/\//i.test(text) || text.startsWith("//");
}

function isLikelyImage(text: string): boolean {
  if (/\s/.test(text) || isLikelyUrl(text) || text.startsWith("/")) return false;
  if (!text.includes("/")) return false;
  const tail = text.slice(text.lastIndexOf("/") + 1);
  return tail.includes(":") || tail.includes("@sha256:");
}

function splitImageTail(segment: string) {
  const digestIndex = segment.indexOf("@sha256:");
  if (digestIndex >= 0) {
    return {
      name: segment.slice(0, digestIndex),
      suffix: segment.slice(digestIndex),
    };
  }

  const tagIndex = segment.lastIndexOf(":");
  if (tagIndex > 0) {
    return {
      name: segment.slice(0, tagIndex),
      suffix: segment.slice(tagIndex),
    };
  }

  return { name: segment, suffix: "" };
}

function truncateImage(text: string, budget: number): string {
  const smartBudget = getStructuredBudget(budget);
  const segments = text.split("/").filter(Boolean);
  if (segments.length < 2) return truncateMiddle(text, smartBudget);
  const tailSegment = segments[segments.length - 1] ?? text;
  const tailParts = splitImageTail(tailSegment);
  const tailNameOnly = `…${tailParts.name}`;

  if (tailNameOnly.length <= smartBudget) return tailNameOnly;

  if (segments.length === 2) {
    return compressStructuredText(
      segments[0] ?? text,
      undefined,
      tailParts.name || tailSegment,
      smartBudget,
      "/",
    );
  }
  const head = `${segments[0]}/${segments[1] ?? ""}`.replace(/\/$/, "");
  const tail =
    tailParts.suffix.length > 0 && smartBudget >= tailSegment.length
      ? tailSegment
      : tailParts.name || tailSegment;
  const middle =
    segments.length > 3
      ? summarizeMiddlePathSegment(segments.slice(2, -1).join("/"))
      : segments.length === 3
        ? "…"
        : undefined;
  return compressStructuredText(head, middle, tail, smartBudget, "/");
}

function truncateArn(text: string, budget: number): string {
  const smartBudget = getStructuredBudget(budget);
  const parts = text.split(":");
  if (parts.length < 6) return truncateMiddle(text, smartBudget);
  const service = parts[2] ?? parts[1] ?? "arn";
  const resource = parts.slice(5).join(":");
  const resourceSegments = resource.split(/[/:]/).filter(Boolean);
  const resourceType = resourceSegments.length > 1 ? resourceSegments[0] : undefined;
  const resourceName = resourceSegments[resourceSegments.length - 1] ?? resource;
  const resourceNameTail =
    resourceName.includes("-") && resourceName.split("-").length > 2
      ? resourceName.split("-").slice(-2).join("-")
      : resourceName;
  const typedTail =
    resourceType != null && resourceType !== resourceNameTail
      ? `${resourceType}/${resourceNameTail}`
      : resourceNameTail;
  const preferred = `${service}:…${typedTail}`;

  if (preferred.length <= smartBudget) return preferred;

  const separatorBudget = 2;
  const resourceBudget = Math.max(
    4,
    Math.min(resourceNameTail.length, smartBudget - separatorBudget - 2),
  );
  const serviceBudget = Math.max(2, smartBudget - resourceBudget - separatorBudget);

  return `${truncateSegmentStart(service, serviceBudget)}:…${truncateMiddle(resourceNameTail, resourceBudget)}`;
}

function detectTruncateStyle(text: string): Exclude<BadgeTruncate, "auto"> {
  if (text.startsWith("arn:")) return "arn";
  if (isLikelyUrl(text)) return "url";
  if (isLikelyImage(text)) return "image";
  if (text.includes("/")) return "path";
  return "suffix";
}

function truncateText(
  text: string,
  truncate: BadgeTruncate,
  maxWidth: BadgeProps["maxWidth"],
): string {
  const budget = deriveCharacterBudget(maxWidth);
  const mode = truncate === "auto" ? detectTruncateStyle(text) : truncate;

  switch (mode) {
    case "prefix":
      return truncatePrefix(text, budget);
    case "suffix":
      return truncateSuffix(text, budget);
    case "arn":
      return truncateArn(text, budget);
    case "image":
      return truncateImage(text, budget);
    case "path":
      return truncatePath(text, budget);
    case "url":
      return truncateUrl(text, budget);
    default:
      return truncateSuffix(text, budget);
  }
}

function resolveDisplayNode(
  node: ReactNode,
  truncate: BadgeTruncate | undefined,
  maxWidth: BadgeProps["maxWidth"],
  alwaysTitle = false,
) {
  const fullText = toPlainText(node);
  if (fullText == null || truncate == null) {
    return {
      content: node,
      fullText,
      title: alwaysTitle ? (fullText ?? undefined) : undefined,
    };
  }

  const content = truncateText(fullText, truncate, maxWidth);
  return {
    content,
    fullText,
    title: alwaysTitle || content !== fullText ? fullText : undefined,
  };
}

function copyTextToClipboard(text: string) {
  const clipboard = globalThis.navigator?.clipboard;
  if (clipboard?.writeText == null) return;
  void clipboard.writeText(text).catch(() => undefined);
}

function renderRoot({
  href,
  target,
  rel,
  className,
  style,
  content,
  canCopy,
  copyText,
}: {
  href: string | undefined;
  target: AnchorHTMLAttributes<HTMLAnchorElement>["target"];
  rel: string | undefined;
  className: string;
  style: CSSProperties | undefined;
  content: ReactNode;
  canCopy: boolean;
  copyText: string | undefined;
}) {
  if (href != null) {
    return (
      <a
        href={href}
        target={target}
        rel={rel ?? (target === "_blank" ? "noopener noreferrer" : undefined)}
        className={className}
        style={style}
      >
        {content}
      </a>
    );
  }

  if (canCopy && copyText != null) {
    return (
      <button
        type="button"
        className={className}
        style={style}
        onClick={() => copyTextToClipboard(copyText)}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={className} style={style}>
      {content}
    </span>
  );
}

// An icon beside text sits in a baseline row through InlineGlyph, so it centres on the text's cap
// height; an icon with no text beside it is centred like any other flex item.
function withGlyph({
  icon,
  size,
  gap,
  text,
}: {
  icon: string | StaticIconComponent | undefined;
  size: string;
  gap: string;
  text: ReactNode;
}) {
  if (!icon) return text;
  if (text == null || text === false) {
    return <Icon {...(typeof icon === "string" ? { name: icon } : { icon })} width={size} className="shrink-0" />;
  }
  return (
    <span className={cn("inline-flex min-w-0 items-baseline", gap)}>
      <InlineGlyph icon={icon} size={size} />
      {text}
    </span>
  );
}

const COPY_CLASSES =
  "cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1";

type ResolvedBadgeProps = BadgeProps & { size: BadgeSize; target: string };

type TextBehavior = {
  normalizedMaxWidth: string | undefined;
  shouldWrapText: boolean;
  /** Whether the badge is width-constrained (max width, truncation or wrapping). */
  constrained: boolean;
  fullTextTitle: boolean;
  /** Classes for the element holding a text segment. */
  classes: string;
};

type Display = ReturnType<typeof resolveDisplayNode>;

function hasRichSignals(props: BadgeProps): boolean {
  const { label, value, status, shape, href, color, textColor, borderColor, labelClassName, valueClassName } = props;
  const signals = [label, value, status, shape, href, color, textColor, borderColor, labelClassName, valueClassName];
  return props.wrap === true || signals.some((signal) => signal != null);
}

function resolveTextBehavior({ maxWidth, truncate, wrap }: BadgeProps): TextBehavior {
  const normalizedMaxWidth = normalizeMaxWidth(maxWidth);
  const shouldWrapText = wrap === true && truncate == null;
  const clipped = normalizedMaxWidth != null || truncate != null;
  let classes = "whitespace-nowrap";
  if (shouldWrapText) classes = "min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]";
  else if (clipped) classes = "min-w-0 overflow-hidden text-ellipsis whitespace-nowrap";
  return {
    normalizedMaxWidth,
    shouldWrapText,
    constrained: clipped || shouldWrapText,
    fullTextTitle: Boolean(shouldExposeFullTextTitle({ maxWidth, truncate, wrap })),
    classes,
  };
}

function countText(count: number | undefined): string | undefined {
  return count === undefined ? undefined : String(count);
}

function isCopyable(href: string | undefined, clickToCopy: boolean | undefined, copyText: string | undefined): boolean {
  return href == null && (clickToCopy ?? true) && copyText != null;
}

function renderLegacyBadge(props: ResolvedBadgeProps, variant: LegacyBadgeVariant, text: TextBehavior) {
  const { tone, size, icon, count, children, className, href, target, rel, truncate, maxWidth, clickToCopy } = props;
  const display = resolveDisplayNode(children, truncate, maxWidth, text.fullTextTitle);
  const copyText = display.fullText ?? countText(count);
  const canCopy = isCopyable(href, clickToCopy, copyText);

  return renderRoot({
    href,
    target,
    rel,
    canCopy,
    copyText,
    className: cn(
      badgeVariants({ tone, variant, size }),
      text.constrained && "min-w-0 max-w-full",
      text.shouldWrapText && "whitespace-normal",
      canCopy && COPY_CLASSES,
      className,
    ),
    style: text.normalizedMaxWidth != null ? { maxWidth: text.normalizedMaxWidth } : {},
    content: withGlyph({ icon, size: "1em", gap: "gap-1", text: legacyBody(props, display, text) }),
  });
}

function legacyBody({ count, children }: BadgeProps, display: Display, text: TextBehavior) {
  if (count === undefined && children == null) return null;
  return (
    <>
      {count !== undefined && <span>{count}</span>}
      {children != null && (
        <span className={text.classes} title={display.title}>
          {display.content}
        </span>
      )}
    </>
  );
}

type RichFrame = { classes: string[]; style: CSSProperties };

type RichLayout = { labelClasses: string[]; labelStyle: CSSProperties; valueClasses: string[] };

type RichParts = {
  richLabel: ReactNode;
  hasValue: boolean;
  hasLabelSegment: boolean;
  label: Display;
  value: Display;
};

function resolveRichParts(props: ResolvedBadgeProps, text: TextBehavior): RichParts {
  const { label, value, children, count, icon, truncate, maxWidth } = props;
  const richLabel = label ?? children;
  const richValue = value ?? (richLabel == null && count !== undefined ? count : undefined);
  const hasValue = richValue != null;
  return {
    richLabel,
    hasValue,
    hasLabelSegment: richLabel != null || Boolean(icon),
    // A label beside a value is never truncated; only the value is.
    label: resolveDisplayNode(richLabel, hasValue ? undefined : truncate, maxWidth, text.fullTextTitle),
    value: resolveDisplayNode(richValue, truncate, maxWidth, text.fullTextTitle),
  };
}

function richToneClass(variant: RichBadgeVariant, explicitStatus: BadgeStatus | undefined): string {
  const status = explicitStatus ?? "info";
  switch (variant) {
    case "status":
      return STATUS_STYLES[status].soft;
    case "metric":
      return "bg-muted/60 text-foreground border-border";
    case "outlined":
      return explicitStatus != null ? STATUS_STYLES[status].outlined : "bg-background text-foreground border-border";
    case "custom":
      return "border-transparent bg-accent text-accent-foreground";
    default:
      return "border-border bg-background text-foreground";
  }
}

function applyRichColors(variant: RichBadgeVariant, hasStatus: boolean, props: BadgeProps, frame: RichFrame) {
  const freeform = variant === "custom" || (variant === "outlined" && !hasStatus);
  if (freeform) {
    applyColorValue(props.color, "backgroundColor", frame.style, frame.classes);
    applyColorValue(props.textColor, "color", frame.style, frame.classes);
  }
  if (freeform || (variant !== "label" && !hasStatus)) {
    applyColorValue(props.borderColor, "borderColor", frame.style, frame.classes);
  }
}

function richFrame(
  props: ResolvedBadgeProps,
  variant: RichBadgeVariant,
  text: TextBehavior,
  canCopy: boolean,
): RichFrame {
  const { tone, status, shape, href } = props;
  const size = RICH_SIZE_CLASSES[props.size];
  const explicitStatus = status ?? toneToStatus(tone);
  const frame: RichFrame = {
    classes: [
      "inline-flex align-middle items-stretch border font-medium shadow-none",
      size.frame,
      size.text,
      text.constrained ? "min-w-0 max-w-full" : "",
      getShapeClasses(shape ?? "pill"),
      text.shouldWrapText ? "whitespace-normal" : "whitespace-nowrap",
      href ? "transition-opacity hover:opacity-80" : "",
      canCopy ? COPY_CLASSES : "",
      richToneClass(variant, explicitStatus),
    ],
    style: text.normalizedMaxWidth != null ? { maxWidth: text.normalizedMaxWidth } : {},
  };
  applyRichColors(variant, explicitStatus != null, props, frame);
  return frame;
}

function labelVariantLayout(props: ResolvedBadgeProps, parts: RichParts, frame: RichFrame): RichLayout {
  const { color, textColor, borderColor } = props;
  const { hasValue, hasLabelSegment } = parts;
  const size = RICH_SIZE_CLASSES[props.size];
  const labelClasses = [
    "inline-flex items-center self-stretch",
    hasValue ? "shrink-0" : "min-w-0",
    size.segment,
    size.gap,
    hasValue ? "border-r border-border/70" : "",
  ];
  const valueClasses = [
    "inline-flex min-w-0 items-center self-stretch",
    textColor == null || hasLabelSegment ? "text-foreground" : "",
    hasLabelSegment ? "flex-1" : "",
    size.segment,
  ];
  const labelStyle: CSSProperties = {};
  if (hasLabelSegment) labelClasses.push("bg-secondary text-secondary-foreground");
  const colored = hasLabelSegment ? { style: labelStyle, classes: labelClasses } : frame;
  applyColorValue(color, "backgroundColor", colored.style, colored.classes);
  applyColorValue(textColor, "color", colored.style, colored.classes);
  applyColorValue(borderColor, "borderColor", frame.style, frame.classes);
  return { labelClasses, labelStyle, valueClasses };
}

function segmentedVariantLayout(
  props: ResolvedBadgeProps,
  variant: RichBadgeVariant,
  parts: RichParts,
): RichLayout {
  const size = RICH_SIZE_CLASSES[props.size];
  const labelClasses = [
    "inline-flex items-center",
    parts.hasValue ? "shrink-0" : "min-w-0",
    size.segment,
    size.gap,
    parts.hasValue ? "border-r border-current/10" : "",
  ];
  const valueClasses = [
    "inline-flex min-w-0 items-center font-semibold",
    parts.hasLabelSegment ? "flex-1" : "",
    size.segment,
  ];
  if (variant === "metric") {
    labelClasses.push("text-muted-foreground");
    valueClasses.push("text-foreground");
  }
  return { labelClasses, labelStyle: {}, valueClasses };
}

function renderRichSegments({
  props,
  text,
  parts,
  layout,
}: {
  props: ResolvedBadgeProps;
  text: TextBehavior;
  parts: RichParts;
  layout: RichLayout;
}) {
  const { label, value, richLabel, hasValue, hasLabelSegment } = parts;
  const size = RICH_SIZE_CLASSES[props.size];
  const labelSegment = withGlyph({
    icon: props.icon,
    size: size.icon,
    gap: size.gap,
    text:
      richLabel != null ? (
        <span className={text.classes} title={label.title}>
          {label.content}
        </span>
      ) : null,
  });

  return (
    <>
      {hasLabelSegment && (
        <span className={cn(layout.labelClasses, props.labelClassName)} style={layout.labelStyle}>
          {labelSegment}
        </span>
      )}
      {hasValue && (
        <span className={cn(layout.valueClasses, props.valueClassName)}>
          <span className={text.classes} title={value.title}>
            {value.content}
          </span>
        </span>
      )}
    </>
  );
}

function renderRichBadge(props: ResolvedBadgeProps, variant: RichBadgeVariant, text: TextBehavior) {
  const { count, className, href, target, rel, clickToCopy } = props;
  const parts = resolveRichParts(props, text);
  const copyText = parts.value.fullText ?? parts.label.fullText ?? countText(count);
  const canCopy = isCopyable(href, clickToCopy, copyText);
  const frame = richFrame(props, variant, text, canCopy);
  const layout =
    variant === "label"
      ? labelVariantLayout(props, parts, frame)
      : segmentedVariantLayout(props, variant, parts);

  return renderRoot({
    href,
    target,
    rel,
    canCopy,
    copyText,
    className: cn(frame.classes, className),
    style: frame.style,
    content: renderRichSegments({ props, text, parts, layout }),
  });
}

export function Badge(props: BadgeProps) {
  const variant = props.variant ?? (hasRichSignals(props) ? "metric" : "soft");
  const resolved: ResolvedBadgeProps = { ...props, size: props.size ?? "md", target: props.target ?? "_self" };
  const text = resolveTextBehavior(props);
  if (isLegacyVariant(variant)) return renderLegacyBadge(resolved, variant, text);
  if (isRichVariant(variant)) return renderRichBadge(resolved, variant, text);
  return null;
}
