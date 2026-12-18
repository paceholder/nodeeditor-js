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
  readonly nodeFill: string;
  readonly nodeStroke: string;
  /** CSS pixels when `screenSpaceLines` is on, world units otherwise. */
  readonly nodeLineWidth: number;
  /** World units. */
  readonly nodeRadius: number;
  readonly textColor: string;
  /**
   * Colour for `currentColor` in a node's monochrome SVG icon, passed by the image-symbol
   * painter to `drawAsset`. Unset: the style's `textColor` (`iconTintOf`).
   */
  readonly iconTint?: string;
  /** Canvas font shorthand in world units (it scales with the node). */
  readonly font: string;
  readonly portFill: string;
  readonly portStroke: string;
  readonly portShape: PortShape;
  /** CSS pixels when `screenSpaceLines` is on, world units otherwise. */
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
  readonly groupStroke: string;
  readonly groupTitleColor: string;
}

export interface ThemeTokens extends StyleTokens, GroupStyleTokens {
  readonly backgroundColor: string;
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
  /** The guide lines drawn between ports a dragged node levels with other nodes' ports. */
  readonly alignmentGuideColor: string;
  /** Background of the minimap's box; the view's own background shows through when transparent. */
  readonly minimapFill: string;
  /** Border of the minimap's box. */
  readonly minimapStroke: string;
  /** Fill of the minimap's frame, the area the main view shows. */
  readonly minimapFrameFill: string;
  /** Border of the minimap's frame. */
  readonly minimapFrameStroke: string;
  readonly errorColor: string;
  readonly warningColor: string;
  /** Keep line widths constant on screen regardless of zoom. */
  readonly screenSpaceLines: boolean;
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
  /** Border of a group that a dragged node is about to join. */
  readonly groupJoinColor: string;
  /** Named group styles: a group's `style` key selects one; unknown keys use the default. */
  readonly groupStyles: Readonly<Record<string, Partial<GroupStyleTokens>>>;
  /** Overrides by node type, port type, or connection kind. */
  readonly typeOverrides: Readonly<Record<string, Partial<StyleTokens>>>;
  /** Overrides by entity ID; they win over type overrides. */
  readonly entityOverrides: Readonly<Record<string, Partial<StyleTokens>>>;
}

/** The tokens that are values, not tables. A patch may set one to `undefined` to take it away. */
type ScalarTokens = Omit<
  ThemeTokens,
  "typeOverrides" | "entityOverrides" | "groupStyles"
>;

type OverridePatch = Readonly<Record<string, Partial<StyleTokens> | undefined>>;

/**
 * A theme patch. Scalars replace. Override tables merge per key; a key set to
 * `undefined` removes that override.
 */
export interface ThemeInput
  extends Readonly<{
    [K in keyof ScalarTokens]?: ScalarTokens[K] | undefined;
  }> {
  readonly typeOverrides?: OverridePatch;
  readonly entityOverrides?: OverridePatch;
  /** Merged per key like the override tables; `undefined` removes a style. */
  readonly groupStyles?: Readonly<
    Record<string, Partial<GroupStyleTokens> | undefined>
  >;
}

export const DEFAULT_THEME: ThemeTokens = deepFreeze({
  nodeFill: "#2f3540",
  nodeStroke: "#8a94a6",
  nodeLineWidth: 1.5,
  nodeRadius: 6,
  textColor: "#e6e9ef",
  font: "13px system-ui, sans-serif",
  portFill: "#d8dde6",
  portStroke: "#1e2024",
  portShape: "circle",
  portRadius: 4,
  connectionColor: "#7fb0e0",
  connectionWidth: 2,
  backgroundColor: "#1e2024",
  gridPattern: "lines",
  gridMinorColor: "#272b32",
  gridMajorColor: "#323843",
  gridMarkColor: "#454c59",
  gridSpacing: 20,
  gridMajorEvery: 5,
  selectionColor: "#ffb454",
  selectionWidth: 2,
  alignmentGuideColor: "#3ea6ff",
  minimapFill: "rgba(30, 32, 36, 0.9)",
  minimapStroke: "#454c59",
  minimapFrameFill: "rgba(62, 166, 255, 0.16)",
  minimapFrameStroke: "#3ea6ff",
  errorColor: "#ef5350",
  warningColor: "#f2b84b",
  screenSpaceLines: true,
  lodReducedBelow: 0.6,
  lodMinimalBelow: 0.25,
  lodOverviewBelow: 0.15,
  lodHidePortsBelow: 0.25,
  groupFill: "rgba(138, 148, 166, 0.10)",
  groupStroke: "#8a94a6",
  groupTitleColor: "#c3c9d4",
  groupRadius: 8,
  groupJoinColor: "#7fd08a",
  groupStyles: {},
  typeOverrides: {},
  entityOverrides: {},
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

/**
 * Patch a theme. Scalars replace; override tables merge per key, so a patch can add one
 * type override without dropping the others, and `{ typeOverrides: { pump: undefined } }`
 * removes the `pump` override.
 */
export function mergeTheme(base: ThemeTokens, patch: ThemeInput): ThemeTokens {
  const { typeOverrides, entityOverrides, groupStyles, ...scalars } = patch;
  const merged: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(scalars)) {
    // A scalar given as `undefined` is not set: the token keeps the value below it.
    if (value !== undefined) merged[key] = value;
  }
  return {
    ...(merged as unknown as ThemeTokens),
    typeOverrides: mergeOverrides(base.typeOverrides, typeOverrides),
    entityOverrides: mergeOverrides(base.entityOverrides, entityOverrides),
    groupStyles: mergeOverrides(base.groupStyles, groupStyles),
  };
}

function omitTables(patch: ThemeInput): Record<string, unknown> {
  const { typeOverrides, entityOverrides, groupStyles, ...scalars } = patch;
  return scalars;
}

/**
 * Add `patch` to the patches before it, as `setTheme` does: scalars replace, override tables
 * merge per key (a key set to `undefined` removes that entry), and a scalar set to
 * `undefined` removes the code value for that token, so the layers below apply again.
 */
export function mergePatches(base: ThemeInput, patch: ThemeInput): ThemeInput {
  const { typeOverrides, entityOverrides, groupStyles, ...scalars } = patch;
  const table = <T>(
    before: Readonly<Record<string, T | undefined>> | undefined,
    after: Readonly<Record<string, T | undefined>> | undefined,
  ): Readonly<Record<string, T>> | undefined => {
    if (before === undefined && after === undefined) return undefined;
    return mergeOverrides<T>(
      mergeOverrides<T>({}, before),
      after as Readonly<Record<string, T | undefined>>,
    );
  };
  const merged: Record<string, unknown> = { ...omitTables(base) };
  for (const [key, value] of Object.entries(scalars)) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  for (const [name, value] of [
    ["typeOverrides", table(base.typeOverrides, typeOverrides)],
    ["entityOverrides", table(base.entityOverrides, entityOverrides)],
    ["groupStyles", table(base.groupStyles, groupStyles)],
  ] as const) {
    if (value !== undefined) merged[name] = value;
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
