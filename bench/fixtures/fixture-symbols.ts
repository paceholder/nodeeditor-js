/**
 * Generic picture assets for the image-symbol fixture nodes. `payload.asset` is
 * `symbol-<shape>-<ports>`: one of eight line drawings of a generic schematic style, with a
 * lead from each port to the drawing so no port hangs in the air. Produced in code so the
 * benchmark and the demo need no static files. Drawn in `currentColor`, so the theme's icon
 * tint colours them.
 */
import type { AssetSource } from "@paceholder/nodeeditor-js/view";

const W = 80;
const H = 56;
const MID = H / 2;

interface Body {
  readonly svg: string;
  /** Where the drawing's outline is at height `y`, seen from the left and from the right. */
  readonly left: (y: number) => number;
  readonly right: (y: number) => number;
}

const circleHalf = (r: number, y: number): number =>
  Math.sqrt(Math.max(0, r * r - (y - MID) * (y - MID)));
const flat = (x: number) => (): number => x;

/** Shape bodies in an 80x56 box. Ports sit at heights 14 to 42, where every outline is. */
const BODIES: readonly Body[] = [
  // circle with a cross (generic rotating machine)
  {
    svg: `<circle cx="40" cy="28" r="22"/><path d="M24 12 56 44M56 12 24 44"/>`,
    left: (y) => 40 - circleHalf(22, y),
    right: (y) => 40 + circleHalf(22, y),
  },
  // bow-tie (generic valve)
  { svg: `<path d="M12 8 68 48V8L12 48Z"/>`, left: flat(12), right: flat(68) },
  // rectangle with a wave (generic vessel)
  {
    svg: `<rect x="10" y="6" width="60" height="44" rx="6"/><path d="M16 28q6-10 12 0t12 0 12 0 12 0"/>`,
    left: flat(10),
    right: flat(70),
  },
  // triangle (generic amplifier)
  {
    svg: `<path d="M14 6V50L68 28Z"/>`,
    left: flat(14),
    right: (y) => 14 + 54 * (1 - Math.abs(y - MID) / 22),
  },
  // rectangle with a diagonal (generic exchanger)
  {
    svg: `<rect x="10" y="10" width="60" height="36"/><path d="M10 46 70 10"/>`,
    left: flat(10),
    right: flat(70),
  },
  // double circle (generic source)
  {
    svg: `<circle cx="30" cy="28" r="18"/><circle cx="50" cy="28" r="18"/>`,
    left: (y) => 30 - circleHalf(18, y),
    right: (y) => 50 + circleHalf(18, y),
  },
  // hexagon (generic tank)
  {
    svg: `<path d="M24 6H56L72 28 56 50H24L8 28Z"/>`,
    left: (y) => 8 + (16 * Math.abs(y - MID)) / 22,
    right: (y) => 72 - (16 * Math.abs(y - MID)) / 22,
  },
  // rectangle with ticks (generic resistive element)
  {
    svg: `<rect x="10" y="10" width="60" height="36"/><path d="M22 10V46M34 10V46M46 10V46M58 10V46"/>`,
    left: flat(10),
    right: flat(70),
  },
];

export const SYMBOL_COUNT = BODIES.length;

const round = (n: number): string => String(Math.round(n * 10) / 10);

/**
 * Leads from the ports to the outline. The geometry puts ports without a placement on the
 * left and right edges, alternating in order (the first on the left), spread evenly down
 * each edge; these leads match that layout.
 */
function leads(body: Body, ports: number): string {
  const left = Math.ceil(ports / 2);
  const right = Math.floor(ports / 2);
  const ys = (n: number) =>
    Array.from({ length: n }, (_, i) => (H * (i + 1)) / (n + 1));
  const lines = [
    ...ys(left).map((y) => `M0 ${round(y)}H${round(body.left(y))}`),
    ...ys(right).map((y) => `M${W} ${round(y)}H${round(body.right(y))}`),
  ];
  return lines.length > 0 ? `<path d="${lines.join("")}"/>` : "";
}

export function symbolSvg(index: number, ports = 0): string {
  const body = BODIES[index % BODIES.length] ?? BODIES[0];
  if (!body) return "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${body.svg}${leads(body, ports)}</svg>`;
}

/** Asset resolver for the fixture refs; resolves from memory, never fetches. */
export function resolveFixtureAsset(ref: string): Promise<AssetSource> {
  const match = /^symbol-(\d+)(?:-(\d+))?$/.exec(ref);
  if (!match) return Promise.reject(new Error(`unknown asset ${ref}`));
  return Promise.resolve({
    kind: "svg",
    text: symbolSvg(Number(match[1]), Number(match[2] ?? 0)),
  });
}
