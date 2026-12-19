/**
 * Derived tokens: the finer colours and the smaller font that a theme may leave unset, worked
 * out from its core values in one place. Painters, the built-in ones and an app's own, read
 * finished values from a resolved style and never mix colours themselves, so a theme that
 * changes its text or border colour changes everything that follows from it.
 */
import { fadeColour, mixColour } from "./colour.js";
import type { GroupStyleTokens, StyleTokens, ThemeTokens } from "./tokens.js";

/** The style tokens a resolved style always has, derived when the theme leaves them unset. */
type DerivedStyleKey =
  | "nodeHoverStroke"
  | "nodeHeaderFill"
  | "nodeDividerColor"
  | "secondaryTextColor"
  | "secondaryFont"
  | "iconTint"
  | "portFill";

type DerivedThemeKey =
  | "alignmentGuideColor"
  | "groupJoinColor"
  | "calloutFill"
  | "calloutTextColor";

/** Everything a painter needs for one entity, every derived value filled in. */
export type ResolvedStyle = Readonly<
  StyleTokens & Required<Pick<StyleTokens, DerivedStyleKey>>
>;

/** The values a group frame is painted with, every derived value filled in. */
export type ResolvedGroupStyle = Readonly<Required<GroupStyleTokens>>;

/** The theme a frame paints with: the tokens, every derived value filled in. */
export type ResolvedTheme = Readonly<
  ThemeTokens &
    ResolvedStyle &
    ResolvedGroupStyle &
    Required<Pick<ThemeTokens, DerivedThemeKey>>
>;

/** How strongly a quieter colour keeps its source: the share of the source laid over the base. */
const HEADER_TINT = 0.05;
const HOVER_LIFT = 0.45;
const DIVIDER_STRENGTH = 0.5;
const SECONDARY_TEXT = 0.72;
const GROUP_TITLE = 0.8;
const CALLOUT_TINT = 0.2;
/** The secondary font's size as a share of the font's. */
const SECONDARY_SIZE = 0.9;

/** The parts of a canvas font shorthand: style and weight words, size in px, family. */
function fontParts(
  font: string,
): { words: string[]; size: number; family: string } | undefined {
  const m = /^\s*(.*?)\s*(\d*\.?\d+)px(?:\/\S+)?\s+(.+?)\s*$/.exec(font);
  if (!m) return undefined;
  const words = (m[1] ?? "").split(/\s+/).filter((w) => w !== "");
  return { words, size: Number(m[2]), family: m[3] ?? "sans-serif" };
}

const WEIGHT = /^(normal|bold|bolder|lighter|\d{3})$/i;

/** The font family of a canvas font shorthand; `sans-serif` when it cannot be read. */
export function fontFamilyOf(font: string): string {
  return fontParts(font)?.family ?? "sans-serif";
}

/**
 * The same font with another weight or size (px), its style words kept; the font unchanged
 * when it cannot be read.
 */
export function restyleFont(
  font: string,
  change: { readonly weight?: number | "bold"; readonly size?: number },
): string {
  const p = fontParts(font);
  if (!p) return font;
  const words = change.weight
    ? [...p.words.filter((w) => !WEIGHT.test(w)), String(change.weight)]
    : p.words;
  const size = change.size ?? p.size;
  return [...words, `${size}px`, p.family].join(" ");
}

/** The style with each derived token it leaves unset worked out from its core values. */
export function deriveStyle<S extends StyleTokens>(s: S): S & ResolvedStyle {
  const size = fontParts(s.font)?.size;
  return {
    ...s,
    nodeHoverStroke:
      s.nodeHoverStroke ?? mixColour(s.textColor, s.nodeStroke, HOVER_LIFT),
    nodeHeaderFill:
      s.nodeHeaderFill ?? mixColour(s.textColor, s.nodeFill, HEADER_TINT),
    nodeDividerColor:
      s.nodeDividerColor ?? fadeColour(s.nodeStroke, DIVIDER_STRENGTH),
    secondaryTextColor:
      s.secondaryTextColor ?? fadeColour(s.textColor, SECONDARY_TEXT),
    secondaryFont:
      s.secondaryFont ??
      (size === undefined
        ? s.font
        : restyleFont(s.font, { size: Math.round(size * SECONDARY_SIZE) })),
    iconTint: s.iconTint ?? s.textColor,
    portFill: s.portFill ?? s.nodeStroke,
  };
}

/** A group style with its unset colours worked out from the theme it belongs to. */
export function deriveGroupStyle(
  g: GroupStyleTokens,
  theme: Pick<StyleTokens, "nodeStroke" | "textColor">,
): ResolvedGroupStyle {
  return {
    groupFill: g.groupFill,
    groupStroke: g.groupStroke ?? theme.nodeStroke,
    groupTitleColor:
      g.groupTitleColor ?? fadeColour(theme.textColor, GROUP_TITLE),
  };
}

/** The theme with every derived token worked out. */
export function deriveTheme(t: ThemeTokens): ResolvedTheme {
  return {
    ...deriveStyle(t),
    ...deriveGroupStyle(t, t),
    alignmentGuideColor: t.alignmentGuideColor ?? t.selectionColor,
    groupJoinColor: t.groupJoinColor ?? t.selectionColor,
    calloutFill:
      t.calloutFill ?? mixColour(t.textColor, t.backgroundColor, CALLOUT_TINT),
    calloutTextColor: t.calloutTextColor ?? t.textColor,
  };
}
