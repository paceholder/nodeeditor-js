/**
 * Level of detail by zoom.
 *
 * Low detail suppresses nonessential text. Selection is typed as the literal `true`: no level
 * can switch it off, so the scene layer always draws it; a node's status is a decoration
 * shown at every level. At `overview` the scene layer draws nodes
 * and connections itself, in batches, and calls no painters (D3).
 */
import type { ThemeTokens } from "../theme/tokens.js";

export type DetailLevel = "full" | "reduced" | "minimal" | "overview";

export interface DetailPolicy {
  readonly level: DetailLevel;
  /** Node titles. */
  readonly title: boolean;
  /** Port labels and other secondary text. */
  readonly secondaryLabels: boolean;
  readonly selection: true;
}

const POLICIES: Readonly<Record<DetailLevel, DetailPolicy>> = {
  full: {
    level: "full",
    title: true,
    secondaryLabels: true,
    selection: true,
  },
  reduced: {
    level: "reduced",
    title: true,
    secondaryLabels: false,
    selection: true,
  },
  minimal: {
    level: "minimal",
    title: false,
    secondaryLabels: false,
    selection: true,
  },
  overview: {
    level: "overview",
    title: false,
    secondaryLabels: false,
    selection: true,
  },
};

type LevelTokens = Pick<
  ThemeTokens,
  "lodReducedBelow" | "lodMinimalBelow" | "lodOverviewBelow"
>;

export function detailLevel(zoom: number, theme: LevelTokens): DetailLevel {
  if (zoom < theme.lodOverviewBelow) return "overview";
  if (zoom < theme.lodMinimalBelow) return "minimal";
  if (zoom < theme.lodReducedBelow) return "reduced";
  return "full";
}

const DETAIL_RANK: Readonly<Record<DetailLevel, number>> = {
  overview: 0,
  minimal: 1,
  reduced: 2,
  full: 3,
};

/** True when `level` shows at least as much as `min` (full > reduced > minimal > overview). */
export function atLeastDetail(level: DetailLevel, min: DetailLevel): boolean {
  return DETAIL_RANK[level] >= DETAIL_RANK[min];
}

export function detailPolicy(zoom: number, theme: LevelTokens): DetailPolicy {
  return POLICIES[detailLevel(zoom, theme)];
}

/**
 * Whether ports are shown at this zoom. Below the threshold the scene layer
 * paints none and picking skips them, so a press there never starts a connection.
 */
export function portsVisible(
  zoom: number,
  theme: Pick<ThemeTokens, "lodHidePortsBelow">,
): boolean {
  return zoom >= theme.lodHidePortsBelow;
}

/**
 * Whether a decoration that behaves like `like` is shown: icons until the overview level,
 * port-like marks while ports are, titles and secondary text while those are, and `always`
 * at every level.
 */
export function decorationShown(
  like: "icon" | "port" | "title" | "secondary-text" | "always",
  detail: DetailPolicy,
  ports: boolean,
): boolean {
  switch (like) {
    case "icon":
      return detail.level !== "overview";
    case "port":
      return ports;
    case "title":
      return detail.title;
    case "secondary-text":
      return detail.secondaryLabels;
    case "always":
      return true;
  }
}
