/**
 * The theme tokens an app can set from CSS. Each scalar token has one CSS custom property,
 * its key in kebab-case after the prefix: `nodeFill` is `--nodeeditor-node-fill`. The kind says how
 * the property's text becomes a value. Tokens that tune behaviour rather than looks (the
 * detail-level thresholds, `scaleWithZoom`) and the override tables stay in code.
 */
import type {
  GridPattern,
  OVERRIDE_TABLES,
  PortShape,
  ThemeInput,
} from "./tokens.js";

export const CSS_PREFIX = "--nodeeditor-";

export type TokenKind =
  | "color"
  | "number"
  | "font"
  | "dash"
  | "portShape"
  | "gridPattern";

type ScalarKey = Exclude<
  keyof ThemeInput,
  (typeof OVERRIDE_TABLES)[number] | "groupStyles"
>;

export interface TokenSpec {
  readonly key: ScalarKey;
  readonly css: string;
  readonly kind: TokenKind;
  /** Numbers only: the smallest value that makes sense, and whether it must be whole. */
  readonly min?: number;
  readonly exclusiveMin?: boolean;
  readonly whole?: boolean;
}

const kebab = (key: string): string =>
  key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const spec = (
  key: ScalarKey,
  kind: TokenKind,
  more: Partial<TokenSpec> = {},
): TokenSpec => ({
  key,
  css: `${CSS_PREFIX}${kebab(key)}`,
  kind,
  ...more,
});

/** A size: zero or more. */
const size = { min: 0 } as const;

export const CSS_TOKENS: readonly TokenSpec[] = [
  spec("backgroundColor", "color"),
  spec("gridPattern", "gridPattern"),
  spec("gridMinorColor", "color"),
  spec("gridMajorColor", "color"),
  spec("gridMarkColor", "color"),
  spec("gridSpacing", "number", { min: 0, exclusiveMin: true }),
  spec("gridMajorEvery", "number", { min: 1, whole: true }),
  spec("nodeFill", "color"),
  spec("nodeStroke", "color"),
  spec("nodeHoverStroke", "color"),
  spec("nodeShadowColor", "color"),
  spec("nodeHeaderFill", "color"),
  spec("nodeDividerColor", "color"),
  spec("nodeLineWidth", "number", size),
  spec("nodeRadius", "number", size),
  spec("textColor", "color"),
  spec("secondaryTextColor", "color"),
  spec("iconTint", "color"),
  spec("font", "font"),
  spec("secondaryFont", "font"),
  spec("portFill", "color"),
  spec("portShape", "portShape"),
  spec("portRadius", "number", size),
  spec("connectionColor", "color"),
  spec("connectionWidth", "number", size),
  spec("connectionDash", "dash"),
  spec("selectionColor", "color"),
  spec("selectionWidth", "number", size),
  spec("alignmentGuideColor", "color"),
  spec("minimapFill", "color"),
  spec("minimapStroke", "color"),
  spec("minimapFrameFill", "color"),
  spec("minimapFrameStroke", "color"),
  spec("calloutFill", "color"),
  spec("calloutTextColor", "color"),
  spec("errorColor", "color"),
  spec("warningColor", "color"),
  spec("groupFill", "color"),
  spec("groupStroke", "color"),
  spec("groupTitleColor", "color"),
  spec("groupRadius", "number", size),
  spec("groupJoinColor", "color"),
];

/** Scalar tokens that CSS does not set: they tune behaviour, not looks. */
export const CODE_ONLY_TOKENS: readonly ScalarKey[] = [
  "scaleWithZoom",
  "lodReducedBelow",
  "lodMinimalBelow",
  "lodOverviewBelow",
  "lodHidePortsBelow",
];

/** Whether a parsed number is acceptable for a numeric token. */
export function inRange(spec: TokenSpec, n: number): boolean {
  if (!Number.isFinite(n)) return false;
  if (
    spec.min !== undefined &&
    (spec.exclusiveMin ? n <= spec.min : n < spec.min)
  ) {
    return false;
  }
  return !spec.whole || Number.isInteger(n);
}

/** A CSS length or number: `2`, `1.5`, `3px`. Anything else is not a value. */
export function parseCssNumber(text: string): number | undefined {
  const m = /^\s*(-?(?:\d+\.?\d*|\.\d+))(?:px)?\s*$/.exec(text);
  return m ? Number(m[1]) : undefined;
}

/** A dash pattern: numbers separated by spaces or commas; `none` is the empty pattern. */
export function parseCssDash(text: string): readonly number[] | undefined {
  const t = text.trim();
  if (t === "") return undefined;
  if (t === "none") return [];
  const parts = t.split(/[\s,]+/).map(parseCssNumber);
  return parts.every((n): n is number => n !== undefined) ? parts : undefined;
}

export function parsePortShape(text: string): PortShape | undefined {
  const t = text.trim();
  return t === "circle" || t === "square" ? t : undefined;
}

export function parseGridPattern(text: string): GridPattern | undefined {
  const t = text.trim();
  return t === "lines" || t === "dots" || t === "crosses" || t === "none"
    ? t
    : undefined;
}
