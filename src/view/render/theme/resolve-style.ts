/**
 * Style resolution: theme defaults, then the type override, then the entity override, then
 * every derived token the result leaves unset (`derive.ts`). Results are cached per theme and
 * per pair of override entries, so a painting loop allocates nothing per entity and mixes no
 * colour twice.
 */
import {
  deriveGroupStyle,
  deriveStyle,
  deriveTheme,
  type ResolvedGroupStyle,
  type ResolvedStyle,
  type ResolvedTheme,
} from "./derive.js";
import type { StyleTokens, ThemeTokens } from "./tokens.js";

export type { ResolvedGroupStyle, ResolvedStyle, ResolvedTheme };

export interface StyleKey {
  /** Node type, port type, or connection kind. */
  readonly type: string;
  readonly id: string;
}

function own<T>(
  table: Readonly<Record<string, T>>,
  key: string,
): T | undefined {
  // Own-property lookup so an ID such as "constructor" never reads the prototype.
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/** The theme each resolved theme came from, so overrides derive from its own values. */
const sources = new WeakMap<ThemeTokens, ThemeTokens>();
const resolved = new WeakMap<ThemeTokens, ResolvedTheme>();
const NONE = {};
const styles = new WeakMap<
  ThemeTokens,
  WeakMap<object, WeakMap<object, ResolvedStyle>>
>();
const groups = new WeakMap<ThemeTokens, WeakMap<object, ResolvedGroupStyle>>();

/** The value under `key`, made and kept on the first ask. */
function entry<K extends object, V>(
  map: WeakMap<K, V>,
  key: K,
  make: () => V,
): V {
  let v = map.get(key);
  if (v === undefined) {
    v = make();
    map.set(key, v);
  }
  return v;
}

/** The tokens a theme was resolved from: the theme itself when it is not a resolved one. */
function sourceOf(theme: ThemeTokens): ThemeTokens {
  return sources.get(theme) ?? theme;
}

/** The theme with every derived token worked out; the same object for the same theme. */
export function resolveTheme(theme: ThemeTokens): ResolvedTheme {
  const source = sourceOf(theme);
  let r = resolved.get(source);
  if (!r) {
    r = deriveTheme(source);
    resolved.set(source, r);
    sources.set(r, source);
  }
  return r;
}

/**
 * `resolveStyle` with one reused key object, for painting loops: a lookup allocates
 * nothing per entity.
 */
export function createStyleLookup(
  theme: ThemeTokens,
): (type: string, id: string) => ResolvedStyle {
  const key = { type: "", id: "" };
  return (type, id) => {
    key.type = type;
    key.id = id;
    return resolveStyle(theme, key);
  };
}

/**
 * The style of one entity. A derived token follows the values after the overrides: a type
 * that sets its own `nodeFill` gets a header tinted from that fill, unless the theme or an
 * override sets the header itself.
 */
export function resolveStyle(theme: ThemeTokens, key: StyleKey): ResolvedStyle {
  const source = sourceOf(theme);
  const byType = own(source.typeOverrides, key.type);
  const byEntity = own(source.entityOverrides, key.id);
  if (!byType && !byEntity) return resolveTheme(source);
  const perTheme = entry(styles, source, () => new WeakMap());
  const perType = entry(perTheme, byType ?? NONE, () => new WeakMap());
  let style = perType.get(byEntity ?? NONE);
  if (!style) {
    style = deriveStyle<StyleTokens>({ ...source, ...byType, ...byEntity });
    perType.set(byEntity ?? NONE, style);
  }
  return style;
}

/**
 * The style of a group: the theme's group tokens, then the named style its `style` key
 * selects, then the colours both leave unset. An unknown or absent key gives the theme's own.
 */
export function resolveGroupStyle(
  theme: ThemeTokens,
  style: string | undefined,
): ResolvedGroupStyle {
  const source = sourceOf(theme);
  const named =
    style === undefined ? undefined : own(source.groupStyles, style);
  if (!named) return resolveTheme(source);
  const perTheme = entry(groups, source, () => new WeakMap());
  let g = perTheme.get(named);
  if (!g) {
    g = deriveGroupStyle({ ...source, ...named }, source);
    perTheme.set(named, g);
  }
  return g;
}

const NO_DASH: readonly number[] = Object.freeze([]);
const validPatterns = new WeakSet<readonly number[]>();

/**
 * The dash pattern a style asks for, in world units: the empty pattern (solid) when it has
 * none or when it is not a list of finite, non-negative numbers that is not all zeros.
 */
export function dashOf(style: ResolvedStyle): readonly number[] {
  const pattern = style.connectionDash;
  if (pattern === undefined || pattern.length === 0) return NO_DASH;
  if (validPatterns.has(pattern)) return pattern;
  const ok =
    Array.isArray(pattern) &&
    pattern.every((n) => Number.isFinite(n) && n >= 0) &&
    pattern.some((n) => n > 0);
  if (!ok) return NO_DASH;
  validPatterns.add(pattern);
  return pattern;
}

/** The minimap's colours: those the theme sets, else derived from the scheme's own colours. */
export interface MinimapColors {
  readonly fill: string;
  readonly stroke: string;
  readonly frameFill: string;
  readonly frameStroke: string;
}

/**
 * The minimap's box and frame colours. Unset ones follow the scheme: the box is the background
 * colour, its border the node border colour, and the frame the selection colour, faintly filled.
 * The box is a DOM element, so CSS `color-mix` gives the translucent fills.
 */
export function minimapColors(theme: ThemeTokens): MinimapColors {
  return {
    fill:
      theme.minimapFill ??
      `color-mix(in srgb, ${theme.backgroundColor} 95%, transparent)`,
    stroke: theme.minimapStroke ?? theme.nodeStroke,
    frameFill:
      theme.minimapFrameFill ??
      `color-mix(in srgb, ${theme.selectionColor} 14%, transparent)`,
    frameStroke: theme.minimapFrameStroke ?? theme.selectionColor,
  };
}
