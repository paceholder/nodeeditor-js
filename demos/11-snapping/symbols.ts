// The symbol types of the snapping demo: simple drawings with ports on their edges.
import type { PortSpec } from "@paceholder/nodeeditor-js";

export interface SymbolType {
  readonly type: string;
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly ports: readonly PortSpec[];
  /** SVG shapes in a box of the symbol's size; pipe stubs reach the ports. */
  readonly art: string;
}

// A port's `placement` is a fraction of the box: (0.5, 0) is the middle of the top edge.
// The side it sits on gives its direction, which decides what it lines up with.
const port = (x: number, y: number): PortSpec => ({
  direction: "undirected",
  typeKey: "pipe",
  placement: { x, y },
});

export const SYMBOLS: readonly SymbolType[] = [
  {
    type: "tank",
    label: "Tank",
    width: 60,
    height: 90,
    ports: [port(0.5, 0), port(0.5, 1), port(1, 0.5)],
    art: '<rect x="8" y="12" width="44" height="66" rx="14"/><path d="M30 0V12M30 78V90M52 45H60"/>',
  },
  {
    type: "pump",
    label: "Pump",
    width: 60,
    height: 60,
    ports: [port(0.5, 0), port(0.5, 1)],
    art: '<circle cx="30" cy="30" r="20"/><path d="M30 0V10M30 50V60M16 40L30 10L44 40"/>',
  },
  {
    type: "valve",
    label: "Valve",
    width: 40,
    height: 60,
    ports: [port(0.5, 0), port(0.5, 1)],
    art: '<path d="M8 12H32L8 48H32ZM20 0V12M20 48V60"/>',
  },
  {
    type: "exchanger",
    label: "Heat exchanger",
    width: 70,
    height: 70,
    ports: [port(0.5, 0), port(0.5, 1), port(0, 0.5), port(1, 0.5)],
    art: '<circle cx="35" cy="35" r="24"/><path d="M35 0V11M35 59V70M0 35H11L24 24L46 46L59 35H70"/>',
  },
];

/** The picture of a symbol, drawn in `currentColor` so the theme's icon tint colours it. */
export function pictureOf(type: string): string {
  const s = SYMBOLS.find((x) => x.type === type);
  if (!s) throw new Error(`unknown picture ${type}`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s.width}" height="${s.height}" ` +
    `viewBox="0 0 ${s.width} ${s.height}" fill="none" stroke="currentColor" ` +
    `stroke-width="2.5" stroke-linejoin="round">${s.art}</svg>`
  );
}
