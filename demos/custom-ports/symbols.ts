// The parts of a coffee machine: line drawings with the ports on their edges. The ports are
// not part of the drawings; the view paints them by their type.
import type { PortSpec } from "@paceholder/nodeeditor-js";

export interface SymbolType {
  readonly type: string;
  readonly label: string;
  readonly ports: readonly PortSpec[];
  /** SVG shapes in a box of `SIZE` by `SIZE`; a stub leads to every port. */
  readonly art: string;
}

export const SIZE = 80;

type Side = "left" | "right" | "top" | "bottom";
const AT = {
  left: { x: 0, y: 0.5 },
  right: { x: 1, y: 0.5 },
  top: { x: 0.5, y: 0 },
  bottom: { x: 0.5, y: 1 },
} as const;
const port = (type: string, side: Side, name?: "in" | "out"): PortSpec => ({
  type,
  placement: AT[side],
  ...(name ? { name } : {}),
});

export const SYMBOLS: readonly SymbolType[] = [
  {
    type: "tank",
    label: "Water tank",
    ports: [port("water", "right")],
    art: '<path d="M14 10V62Q14 70 22 70H52Q60 70 60 62V10M60 40H80"/><path d="M14 30Q22 24 30 30T46 30T60 30"/>',
  },
  {
    type: "pump",
    label: "Pump",
    ports: [
      port("water", "left"),
      port("water", "right"),
      port("power", "bottom"),
      port("signal", "top", "in"),
    ],
    art: '<circle cx="40" cy="40" r="24"/><path d="M30 26L58 40L30 54ZM0 40H16M64 40H80M40 64V80M40 0V16"/>',
  },
  {
    type: "boiler",
    label: "Boiler",
    ports: [
      port("water", "left"),
      port("water", "right"),
      port("heat", "bottom"),
      port("signal", "top", "out"),
    ],
    art: '<rect x="16" y="14" width="48" height="52" rx="14"/><path d="M0 40H16M64 40H80M40 66V80M40 0V42"/><circle cx="40" cy="47" r="5"/>',
  },
  {
    type: "heater",
    label: "Heater",
    ports: [port("heat", "top"), port("power", "left")],
    art: '<rect x="14" y="18" width="52" height="44" rx="5"/><path d="M0 40H22L27 30L35 50L43 30L51 50L56 40M40 0V18"/>',
  },
  {
    type: "supply",
    label: "Power supply",
    ports: [port("power", "right"), port("power", "top")],
    art: '<rect x="14" y="16" width="50" height="50" rx="8"/><path d="M42 24L30 43H39L35 58L48 38H39ZM64 40H80M40 0V16"/>',
  },
  {
    type: "cup",
    label: "Cup",
    ports: [port("water", "left")],
    art: '<path d="M0 40H12V24H60V46Q60 64 42 64H30Q12 64 12 46V40M60 30H66Q74 30 74 38T66 46H60M10 72H62M28 16Q24 11 28 6M44 16Q40 11 44 6"/>',
  },
];

/** The picture of a symbol, in `currentColor`, so it takes the theme's text colour. */
export function pictureOf(type: string): string {
  const s = SYMBOLS.find((x) => x.type === type);
  if (!s) throw new Error(`unknown picture ${type}`);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" ` +
    `viewBox="0 0 ${SIZE} ${SIZE}" fill="none" stroke="currentColor" ` +
    `stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${s.art}</svg>`
  );
}
