// The only computation on this page: mixing three channel values into a colour. The
// library has no data flow; it stores nodes, ports and wires. Which value arrives at which
// input is read from the wires by the page (graph-hooks.ts), the way a host adds its own
// propagation on top of the graph.

export const CHANNEL_MAX = 255;

const clamp = (v: number) => Math.min(CHANNEL_MAX, Math.max(0, Math.round(v)));
const hex = (v: number) => clamp(v).toString(16).padStart(2, "0");

/** The colour of three channel values, as CSS hex and as rgb() text. */
export function mixColour(
  red: number,
  green: number,
  blue: number,
): { readonly hex: string; readonly rgb: string } {
  return {
    hex: `#${hex(red)}${hex(green)}${hex(blue)}`,
    rgb: `rgb(${clamp(red)}, ${clamp(green)}, ${clamp(blue)})`,
  };
}
