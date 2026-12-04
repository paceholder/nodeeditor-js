/**
 * Tint colours for monochrome SVG assets. A tint is written into SVG markup in place of
 * `currentColor`, so only a strict grammar is accepted: hex colours and simple `rgb()`,
 * `rgba()`, `hsl()` and `hsla()` forms with digits, dots, commas, percent signs, spaces and
 * slashes. Nothing accepted can close an attribute or start an element.
 */

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTION = /^(?:rgba?|hsla?)\([0-9.,% /]+\)$/i;
const MAX_LENGTH = 64;

/** The tint if it is a plain CSS colour, otherwise `undefined` (draw untinted). */
export function safeTint(tint: string | undefined): string | undefined {
  if (tint === undefined || tint.length > MAX_LENGTH) return undefined;
  return HEX.test(tint) || FUNCTION.test(tint) ? tint : undefined;
}

/** SVG text with every `currentColor` replaced by a tint that passed `safeTint`. */
export function applyTint(svg: string, tint: string): string {
  return svg.replace(/currentColor/gi, tint);
}
