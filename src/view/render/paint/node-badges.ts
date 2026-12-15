/**
 * Node badges: one row of round filled badges the scene layer draws after the painter, in
 * node-local space and at every detail level, so they turn with the node and no painter or
 * detail level can hide them. The first badge is centred on the body's top-right corner and
 * each next one sits further left on the top edge, its disc clear of the previous one. Sizes
 * are constant in screen pixels. Badges differ by shape and size, not only colour: error and
 * warning badges are small plain dots; the badge of a node the current drag cannot move is a
 * larger disc holding the same padlock, at the same size and line width, as a group frame's.
 */
import type { Point, Rect } from "../../../core/index.js";
import { drawPadlock, PADLOCK_INK_CENTRE } from "../primitives/icons.js";
import type { DiagnosticBadge } from "../registries/painter-types.js";
import type { ThemeTokens } from "../theme/tokens.js";

/** Radius of an error or warning dot, screen pixels. */
export const DOT_RADIUS_PX = 5;
/** Space between the padlock and the edge of its disc, screen pixels (on each side). */
export const PADLOCK_MARGIN_PX = 3;
/** Clear space between neighbouring discs, screen pixels. */
export const BADGE_GAP_PX = 3;
/** Width of the ring in the background colour that sets a badge off what lies under it. */
const HALO_PX = 1.5;
/** Padlock stroke, CSS pixels: the group frame painter's. */
export const PADLOCK_LINE_PX = 1.5;

export type NodeBadge =
  | { readonly kind: "blocked" }
  | {
      readonly kind: "diagnostic";
      readonly severity: DiagnosticBadge["severity"];
    };

/**
 * Sizes for one frame. `px` is local units per screen pixel (1 / zoom), `line` the unit line
 * widths use (the layer's `unit`), and `lockSizePx` the side of a group frame's padlock box
 * (the scene's group frame metrics), so the node padlock and the group padlock cannot differ.
 */
export interface BadgeScale {
  readonly px: number;
  readonly line: number;
  readonly lockSizePx: number;
}

/** The badges of a node, in row order: the padlock first, so it sits on the corner. */
export function nodeBadges(
  blocked: boolean,
  diagnostics: readonly DiagnosticBadge[],
): NodeBadge[] {
  const out: NodeBadge[] = blocked ? [{ kind: "blocked" }] : [];
  for (const d of diagnostics)
    out.push({ kind: "diagnostic", severity: d.severity });
  return out;
}

/** Radius of a badge, screen pixels. */
export function badgeRadiusPx(badge: NodeBadge, lockSizePx: number): number {
  return badge.kind === "blocked"
    ? lockSizePx / 2 + PADLOCK_MARGIN_PX
    : DOT_RADIUS_PX;
}

/**
 * Centres of discs with the given radii (local units) on the top edge of `bounds`: the first
 * on the top-right corner, each next one left of the previous with `gap` between the discs.
 */
export function badgeCentres(
  bounds: Rect<"local">,
  radii: readonly number[],
  gap: number,
): Point<"local">[] {
  const out: Point<"local">[] = [];
  let x = bounds.x + bounds.w;
  radii.forEach((r, i) => {
    if (i > 0) x -= (radii[i - 1] ?? 0) + gap + r;
    out.push({ x, y: bounds.y } as Point<"local">);
  });
  return out;
}

/** Relative luminance of a `#rgb` or `#rrggbb` colour; undefined for anything else. */
function luminance(color: string): number | undefined {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim());
  if (!m?.[1]) return undefined;
  const hex =
    m[1].length === 3
      ? m[1]
          .split("")
          .map((c) => c + c)
          .join("")
      : m[1];
  const channel = (i: number): number => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/**
 * The icon colour on a badge filled with `fill`: whichever of the theme's background and text
 * colours contrasts more with it. A colour that is not plain hex falls back to the background.
 */
export function badgeInk(
  fill: string,
  theme: Pick<ThemeTokens, "backgroundColor" | "textColor">,
): string {
  const f = luminance(fill);
  const bg = luminance(theme.backgroundColor);
  const text = luminance(theme.textColor);
  if (f === undefined || bg === undefined || text === undefined)
    return theme.backgroundColor;
  const contrast = (a: number): number =>
    (Math.max(a, f) + 0.05) / (Math.min(a, f) + 0.05);
  return contrast(text) > contrast(bg)
    ? theme.textColor
    : theme.backgroundColor;
}

/** Context transform: node-local space. */
export function drawNodeBadges(
  ctx: CanvasRenderingContext2D,
  bounds: Rect<"local">,
  badges: readonly NodeBadge[],
  theme: ThemeTokens,
  scale: BadgeScale,
): void {
  if (badges.length === 0) return;
  const radii = badges.map(
    (b) => badgeRadiusPx(b, scale.lockSizePx) * scale.px,
  );
  const centres = badgeCentres(bounds, radii, BADGE_GAP_PX * scale.px);
  badges.forEach((badge, i) => {
    const c = centres[i];
    const r = radii[i];
    if (!c || r === undefined) return;
    const fill =
      badge.kind === "diagnostic" && badge.severity === "error"
        ? theme.errorColor
        : theme.warningColor;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = HALO_PX * scale.line;
    ctx.strokeStyle = theme.backgroundColor;
    ctx.stroke();
    if (badge.kind !== "blocked") return;
    // The group frame's padlock: same box side and line width.
    const ink = badgeInk(fill, theme);
    const s = scale.lockSizePx * scale.px;
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    drawPadlock(
      ctx,
      { x: c.x - s / 2, y: c.y - s * PADLOCK_INK_CENTRE, w: s, h: s },
      true,
      PADLOCK_LINE_PX * scale.line,
    );
  });
}
