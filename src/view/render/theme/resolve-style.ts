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

/** A node or port as styling sees it: its type and its ID. */
export interface Styled {
  readonly type: string;
  readonly id: string;
}

type Layer = Partial<StyleTokens>;

/** One step of the cache: the style of the layers so far, and the steps after each next layer. */
interface CacheStep {
  style?: ResolvedStyle;
  readonly next: WeakMap<Layer, CacheStep>;
}

const steps = new WeakMap<ThemeTokens, CacheStep>();
const newStep = (): CacheStep => ({ next: new WeakMap() });

/**
 * The theme with `a`, `b`, `c` and `d` laid over it in that order (absent ones skipped), then
 * every derived token they leave unset. Cached under the layer objects themselves, so the same
 * layers give the same object and a painting loop allocates nothing.
 */
function layered(
  theme: ThemeTokens,
  a?: Layer,
  b?: Layer,
  c?: Layer,
  d?: Layer,
): ResolvedStyle {
  const source = sourceOf(theme);
  if (!a && !b && !c && !d) return resolveTheme(source);
  let step = entry(steps, source, newStep);
  if (a) step = entry(step.next, a, newStep);
  if (b) step = entry(step.next, b, newStep);
  if (c) step = entry(step.next, c, newStep);
  if (d) step = entry(step.next, d, newStep);
  step.style ??= deriveStyle<StyleTokens>({
    ...source,
    ...a,
    ...b,
    ...c,
    ...d,
  });
  return step.style;
}

/**
 * A node's style: the theme, its type's override, its own. A derived token follows the values
 * after the overrides: a node type with its own `nodeFill` gets a header tinted from that fill,
 * unless the theme or an override sets the header itself.
 */
export function resolveNodeStyle(
  theme: ThemeTokens,
  node: Styled,
): ResolvedStyle {
  const t = sourceOf(theme);
  return layered(
    t,
    own(t.nodeTypeOverrides, node.type),
    own(t.nodeOverrides, node.id),
  );
}

/**
 * A port's style: its node's layers, then its type's override and its own, so a port follows a
 * node that sets its own border or fill unless the port sets them. Without its node, the port
 * layers alone.
 */
export function resolvePortStyle(
  theme: ThemeTokens,
  port: Styled,
  node: Styled | undefined,
): ResolvedStyle {
  const t = sourceOf(theme);
  return layered(
    t,
    node && own(t.nodeTypeOverrides, node.type),
    node && own(t.nodeOverrides, node.id),
    own(t.portTypeOverrides, port.type),
    own(t.portOverrides, port.id),
  );
}

/** A connection's style: the theme, its kind's override, its own. */
export function resolveConnectionStyle(
  theme: ThemeTokens,
  connection: { readonly kind: string; readonly id: string },
): ResolvedStyle {
  const t = sourceOf(theme);
  return layered(
    t,
    own(t.connectionKindOverrides, connection.kind),
    own(t.connectionOverrides, connection.id),
  );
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
