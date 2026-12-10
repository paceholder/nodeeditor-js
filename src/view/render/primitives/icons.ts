/**
 * Icons the library draws in more than one place: the padlock (group frames, the connect
 * preview's "unavailable" glyph, the badge of a node a drag cannot move) and the pin (group
 * frames). One drawing per icon, so the same meaning always has the same picture. Each icon
 * fills and strokes with the context's current `fillStyle` and `strokeStyle`, in whatever
 * space the transform is set to; `box` is the square the icon fits in.
 */

/** The square an icon is drawn in, in the context's current space. */
type IconBox = Readonly<{ x: number; y: number; w: number; h: number }>;

/**
 * Padlock in `box`: a body, and a shackle that is lifted off one side when open. Closed, the
 * body is filled.
 */
export function drawPadlock(
  ctx: CanvasRenderingContext2D,
  box: IconBox,
  locked: boolean,
  lineWidth: number,
): void {
  const { x, y, w, h } = box;
  const bodyTop = y + h * 0.48;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.rect(x + w * 0.18, bodyTop, w * 0.64, h * 0.42);
  if (locked) ctx.fill();
  ctx.stroke();
  const radius = w * 0.2;
  ctx.beginPath();
  if (locked) {
    ctx.arc(x + w / 2, bodyTop, radius, Math.PI, 0);
  } else {
    // Open: the shackle swings to the right and its free end hangs in the air.
    ctx.arc(x + w / 2 + radius, bodyTop, radius, Math.PI, 0);
    ctx.lineTo(x + w / 2 + 2 * radius, bodyTop - h * 0.14);
  }
  ctx.stroke();
}

/**
 * The fraction of the box height at which a closed padlock's ink is centred vertically
 * (from the shackle's top to the body's bottom), so a caller can centre it in a circle.
 */
export const PADLOCK_INK_CENTRE = (0.28 + 0.9) / 2;

/**
 * Push pin in `box`: upright and filled when pinned, tilted and hollow when not, so the
 * two differ by more than color.
 */
export function drawPin(
  ctx: CanvasRenderingContext2D,
  box: IconBox,
  pinned: boolean,
  lineWidth: number,
): void {
  const { x, y, w, h } = box;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (!pinned) ctx.rotate(Math.PI / 4);
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.rect(-w * 0.18, -h * 0.4, w * 0.36, h * 0.34);
  if (pinned) ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w * 0.32, -h * 0.04);
  ctx.lineTo(w * 0.32, -h * 0.04);
  ctx.moveTo(0, -h * 0.04);
  ctx.lineTo(0, h * 0.42);
  ctx.stroke();
  ctx.restore();
}
