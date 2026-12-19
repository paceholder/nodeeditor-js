/**
 * Theme tokens.
 *
 * Plain data, no CSS framework. `StyleTokens` are the values a single entity is painted
 * with; `ThemeTokens` adds view-wide values (background, grid, selection, detail
 * thresholds) and the override tables. Each view owns its theme, so two views of one
 * model never affect each other.
 */
import { deepFreeze } from "../../platform/deep-freeze.js";

export type PortShape = "circle" | "square";

/** How the background draws the grid: lines, a dot or a small cross at each grid point, or nothing. */
export type GridPattern = "lines" | "dots" | "crosses" | "none";

/** Everything a painter needs for one entity. */
export interface StyleTokens {
  /**
   * The canvas behind everything. A style carries it so a painter can knock text out of
   * what lies behind it (the halo of a symbol's label).
   */
  readonly backgroundColor: string;
  readonly nodeFill: string;
  readonly nodeStroke: string;
  /** Border of a node under the pointer. Unset: the text colour laid over the border at 45%. */
  readonly nodeHoverStroke?: string;
  /** The soft shadow under a node's body; `transparent` for none. */
  readonly nodeShadowColor: string;
  /** Fill of a card's header. Unset: the text colour laid over the node fill at 5%. */
  readonly nodeHeaderFill?: string;
  /** The line between a card's header and its body. Unset: the border colour, half strength. */
  readonly nodeDividerColor?: string;
  /** World units that follow the zoom, or CSS pixels when `scaleWithZoom` is off. */
  readonly nodeLineWidth: number;
  /** World units. */
  readonly nodeRadius: number;
  readonly textColor: string;
  /**
   * Quieter text: port labels and a card's secondary text. Unset: the text colour at 72%
   * strength.
   */
  readonly secondaryTextColor?: string;
  /**
   * Colour for `currentColor` in a node's monochrome SVG icon, passed by the image-symbol
   * painter to `drawAsset`. Unset: the style's `textColor` (`iconTintOf`).
   */
  readonly iconTint?: string;
  /** Canvas font shorthand in world units (it scales with the node). */
  readonly font: string;
  /**
   * Smaller text: port labels and a card's secondary text. Unset: the font at 90% of its size,
   * rounded to a whole pixel (12 px for the default 13).
   */
  readonly secondaryFont?: string;
  /**
   * The port's colour: a connected port is a disc of it, a free one a ring of it around the
   * node fill. Unset: the node's border colour.
   */
  readonly portFill?: string;
  readonly portShape: PortShape;
  /** World units that follow the zoom, or CSS pixels when `scaleWithZoom` is off. */
  readonly portRadius: number;
  readonly connectionColor: string;
  readonly connectionWidth: number;
  /**
   * Dash pattern of connections: lengths of dash and gap in world units, so it scales
   * with the zoom. Absent or empty draws a solid line; a pattern that is not a list of
   * finite, non-negative numbers is ignored (`dashOf`).
   */
  readonly connectionDash?: readonly number[];
}

/** The values one group frame is painted with. */
export interface GroupStyleTokens {
  readonly groupFill: string;
  /** Unset: the node border colour. */
  readonly groupStroke?: string;
  /** Unset: the text colour at 80% strength. */
  readonly groupTitleColor?: string;
}

export interface ThemeTokens extends StyleTokens, GroupStyleTokens {
  /** How the grid is drawn; `none` paints only the background colour. */
  readonly gridPattern: GridPattern;
  readonly gridMinorColor: string;
  readonly gridMajorColor: string;
  /**
   * Colour of grid dots and crosses at every level. A mark is much smaller than a line, so it
   * needs more contrast than the line colours to be seen.
   */
  readonly gridMarkColor: string;
  /** World units between minor grid lines or marks. */
  readonly gridSpacing: number;
  /** Every n-th grid line is a major line; it is also the step from one grid level to the next. */
  readonly gridMajorEvery: number;
  readonly selectionColor: string;
  readonly selectionWidth: number;
  /**
   * The guide lines drawn between ports a dragged node levels with other nodes' ports. Unset:
   * the selection colour, the one accent.
   */
  readonly alignmentGuideColor?: string;
  /** Background of the minimap's box. Unset: the background colour (`minimapColors`). */
  readonly minimapFill?: string;
  /** Border of the minimap's box. Unset: the node border colour. */
  readonly minimapStroke?: string;
  /** Fill of the minimap's frame, the area the main view shows. Unset: a faint selection colour. */
  readonly minimapFrameFill?: string;
  /** Border of the minimap's frame. Unset: the selection colour. */
  readonly minimapFrameStroke?: string;
  /**
   * Fill of the callout that answers at a port, with no border. Unset: the text colour laid
   * over the background at 20%, one step off the canvas.
   */
  readonly calloutFill?: string;
  /** Text of that callout. Unset: the text colour. */
  readonly calloutTextColor?: string;
  readonly errorColor: string;
  readonly warningColor: string;
  /**
   * Widths and port radii follow the zoom, as the rest of the scene does (true, the default),
   * down to half their size; false keeps them their size in CSS pixels at every zoom.
   */
  readonly scaleWithZoom: boolean;
  /** Zoom below which the level is `reduced`. */
  readonly lodReducedBelow: number;
  /** Zoom below which the level is `minimal`. */
  readonly lodMinimalBelow: number;
  /** Zoom below which the level is `overview`: batched outlines, no painters (D3). */
  readonly lodOverviewBelow: number;
  /**
   * Zoom below which ports are neither painted nor picked; 0 keeps them at
   * every zoom.
   */
  readonly lodHidePortsBelow: number;
  /** Corner radius of a group frame, world units. */
  readonly groupRadius: number;
  /** Border of a group that a dragged node is about to join. Unset: the selection colour. */
  readonly groupJoinColor?: string;
  /** Named group styles: a group's `style` key selects one; unknown keys use the default. */
  readonly groupStyles: Readonly<Record<string, Partial<GroupStyleTokens>>>;
  /** Overrides by node type: they win over the theme for every node of that type. */
  readonly nodeTypeOverrides: OverrideTable;
  /** Overrides by port type: they win over the port's node for every port of that type. */
  readonly portTypeOverrides: OverrideTable;
  /** Overrides by connection kind. */
  readonly connectionKindOverrides: OverrideTable;
  /** Overrides by node ID; they win over the node's type. */
  readonly nodeOverrides: OverrideTable;
  /** Overrides by port ID; they win over the port's type. */
  readonly portOverrides: OverrideTable;
  /** Overrides by connection ID; they win over the connection's kind. */
  readonly connectionOverrides: OverrideTable;
}

/** Style values by key: a type, a kind or an ID, one table per kind of key. */
export type OverrideTable = Readonly<Record<string, Partial<StyleTokens>>>;

/** The override tables, one per kind of key. */
export const OVERRIDE_TABLES = [
  "nodeTypeOverrides",
  "portTypeOverrides",
  "connectionKindOverrides",
  "nodeOverrides",
  "portOverrides",
  "connectionOverrides",
] as const;

/** Every table of a theme: the override tables and the named group styles. */
const TABLES = [...OVERRIDE_TABLES, "groupStyles"] as const;
type TableKey = (typeof TABLES)[number];

/** The tokens that are values, not tables. A patch may set one to `undefined` to take it away. */
type ScalarTokens = Omit<ThemeTokens, TableKey>;

type OverridePatch = Readonly<Record<string, Partial<StyleTokens> | undefined>>;

/**
 * A theme patch. Scalars replace. Override tables merge per key; a key set to
 * `undefined` removes that override.
 */
export interface ThemeInput
  extends Readonly<{
    [K in keyof ScalarTokens]?: ScalarTokens[K] | undefined;
  }> {
  readonly nodeTypeOverrides?: OverridePatch;
  readonly portTypeOverrides?: OverridePatch;
  readonly connectionKindOverrides?: OverridePatch;
  readonly nodeOverrides?: OverridePatch;
  readonly portOverrides?: OverridePatch;
  readonly connectionOverrides?: OverridePatch;
  /** Merged per key like the override tables; `undefined` removes a style. */
  readonly groupStyles?: Readonly<
    Record<string, Partial<GroupStyleTokens> | undefined>
  >;
}

/** The system font stack the defaults use. */
const SYSTEM_FONTS =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export const DEFAULT_THEME: ThemeTokens = deepFreeze({
  nodeFill: "#2b3039",
  nodeStroke: "#67707f",
  nodeShadowColor: "rgba(0, 0, 0, 0.5)",
  nodeLineWidth: 1.5,
  nodeRadius: 6,
  textColor: "#e6e9ef",
  font: `13px ${SYSTEM_FONTS}`,
  portShape: "circle",
  portRadius: 4,
  connectionColor: "#7a8396",
  connectionWidth: 2,
  backgroundColor: "#1c1f25",
  gridPattern: "lines",
  gridMinorColor: "#23272e",
  gridMajorColor: "#2e333c",
  gridMarkColor: "#454c59",
  gridSpacing: 20,
  gridMajorEvery: 5,
  selectionColor: "#4ea1f3",
  selectionWidth: 2,
  errorColor: "#ef5350",
  warningColor: "#f2b84b",
  scaleWithZoom: true,
  lodReducedBelow: 0.6,
  lodMinimalBelow: 0.25,
  lodOverviewBelow: 0.15,
  lodHidePortsBelow: 0.25,
  groupFill: "rgba(138, 148, 166, 0.08)",
  groupRadius: 10,
  groupStyles: {},
  nodeTypeOverrides: {},
  portTypeOverrides: {},
  connectionKindOverrides: {},
  nodeOverrides: {},
  portOverrides: {},
  connectionOverrides: {},
});

function mergeOverrides<T>(
  base: Readonly<Record<string, T>>,
  patch: Readonly<Record<string, T | undefined>> | undefined,
): Readonly<Record<string, T>> {
  const merged: Record<string, T> = { ...base };
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

type AnyTable = Readonly<Record<string, unknown>>;

/** The scalars of a patch, without its tables. */
function scalarsOf(patch: ThemeInput): Record<string, unknown> {
  const scalars: Record<string, unknown> = { ...patch };
  for (const name of TABLES) delete scalars[name];
  return scalars;
}

/**
 * Patch a theme. Scalars replace; tables merge per key, so a patch can add one node type
 * override without dropping the others, and `{ nodeTypeOverrides: { pump: undefined } }`
 * removes the `pump` override.
 */
export function mergeTheme(base: ThemeTokens, patch: ThemeInput): ThemeTokens {
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(scalarsOf(patch))) {
    // A scalar given as `undefined` is not set: the token keeps the value below it.
    if (value !== undefined) merged[key] = value;
  }
  for (const name of TABLES)
    merged[name] = mergeOverrides(
      base[name] as AnyTable,
      patch[name] as AnyTable | undefined,
    );
  return merged as unknown as ThemeTokens;
}

/**
 * Add `patch` to the patches before it, as `setTheme` does: scalars replace, tables merge per
 * key (a key set to `undefined` removes that entry), and a scalar set to `undefined` removes
 * the code value for that token, so the layers below apply again.
 */
export function mergePatches(base: ThemeInput, patch: ThemeInput): ThemeInput {
  const merged = scalarsOf(base);
  for (const [key, value] of Object.entries(scalarsOf(patch))) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  for (const name of TABLES) {
    const before = base[name] as AnyTable | undefined;
    const after = patch[name] as AnyTable | undefined;
    if (before === undefined && after === undefined) continue;
    merged[name] = mergeOverrides(mergeOverrides({}, before), after);
  }
  return merged as ThemeInput;
}

/**
 * The theme a view paints with: the defaults, then the values that CSS custom properties
 * give, then what the app sets in code, which always wins.
 */
export function composeTheme(css: ThemeInput, code: ThemeInput): ThemeTokens {
  return mergeTheme(mergeTheme(DEFAULT_THEME, css), code);
}

/** JSON with the keys of every object sorted, so two equal tables compare equal in any key order. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_key, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v,
  );
}

/** Whether two themes paint the same: scalars by value, the dash pattern and the tables by content. */
export function sameTheme(a: ThemeTokens, b: ThemeTokens): boolean {
  if (a === b) return true;
  const x = a as unknown as Record<string, unknown>;
  const y = b as unknown as Record<string, unknown>;
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const key of keys) {
    const u = x[key];
    const v = y[key];
    if (u === v) continue;
    if (
      typeof u === "object" &&
      typeof v === "object" &&
      u !== null &&
      v !== null
    ) {
      if (stable(u) === stable(v)) continue;
    }
    return false;
  }
  return true;
}
