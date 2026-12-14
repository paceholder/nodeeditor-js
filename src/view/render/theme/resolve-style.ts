/**
 * Style resolution: theme defaults, then the type override, then the entity
 * override. With no override the theme itself is returned, so the common case allocates
 * nothing per painted entity.
 */
import type { GroupStyleTokens, StyleTokens, ThemeTokens } from "./tokens.js";

export type ResolvedStyle = Readonly<StyleTokens>;

export interface StyleKey {
  /** Node type, port type key, or connection kind. */
  readonly type: string;
  readonly id: string;
}

function own(
  table: Readonly<Record<string, Partial<StyleTokens>>>,
  key: string,
): Partial<StyleTokens> | undefined {
  // Own-property lookup so an ID such as "constructor" never reads the prototype.
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/**
 * `resolveStyle` with one reused key object, for painting loops: a lookup allocates
 * nothing per entity when no override applies.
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

export function resolveStyle(theme: ThemeTokens, key: StyleKey): ResolvedStyle {
  const byType = own(theme.typeOverrides, key.type);
  const byEntity = own(theme.entityOverrides, key.id);
  if (!byType && !byEntity) return theme;
  return { ...theme, ...byType, ...byEntity };
}

/**
 * The style of a group: the theme's group tokens, then the named style its `style` key
 * selects. An unknown or absent key gives the theme's own values.
 */
export function resolveGroupStyle(
  theme: ThemeTokens,
  style: string | undefined,
): Readonly<GroupStyleTokens> {
  const named =
    style !== undefined && Object.hasOwn(theme.groupStyles, style)
      ? theme.groupStyles[style]
      : undefined;
  return named ? { ...theme, ...named } : theme;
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

/**
 * The colour for `currentColor` in a monochrome icon: the style's icon tint, or its text
 * colour when no tint is set, so an icon shows on the theme's background by default.
 */
export function iconTintOf(style: ResolvedStyle): string {
  return style.iconTint ?? style.textColor;
}
