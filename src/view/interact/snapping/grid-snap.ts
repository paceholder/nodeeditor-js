/** The one grid rounding that move, resize and the drop target's ghost share. */

/** `value` rounded to the nearest multiple of `step` (a positive step). */
export function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}
