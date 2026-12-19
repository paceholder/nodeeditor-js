/**
 * Turn the colour string that a browser returns for a computed `color` into sRGB, with no
 * canvas readback (which privacy features add noise to). Understood: `#rgb[a]`, `rgb()`,
 * `rgba()`, `hsl()`, `hsla()`, `hwb()` as browsers serialize them, `lab()`, `lch()`, `oklab()`,
 * `oklch()` and `color()` in `srgb`, `srgb-linear`, `display-p3`, `xyz`, `xyz-d65` and
 * `xyz-d50`. A colour outside the sRGB gamut is clipped. Anything else gives `undefined`.
 * The result is `#rrggbb`, or `rgba(r, g, b, a)` when it is not opaque.
 */
type Rgb = readonly [number, number, number];

const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

/** A component: a number, a percentage of `full`, a hue in degrees, or `none`. */
function component(text: string, full: number): number | undefined {
  const t = text.trim().toLowerCase();
  if (t === "none") return 0;
  if (t.endsWith("%")) {
    const n = t.slice(0, -1);
    return NUMBER.test(n) ? (Number(n) / 100) * full : undefined;
  }
  const bare = t.endsWith("deg") ? t.slice(0, -3) : t;
  return NUMBER.test(bare) ? Number(bare) : undefined;
}

const encode = (c: number): number => {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
};
const decode = (c: number): number =>
  Math.abs(c) <= 0.04045
    ? c / 12.92
    : Math.sign(c) * ((Math.abs(c) + 0.055) / 1.055) ** 2.4;

const mul = (m: readonly number[], v: Rgb): Rgb => [
  (m[0] ?? 0) * v[0] + (m[1] ?? 0) * v[1] + (m[2] ?? 0) * v[2],
  (m[3] ?? 0) * v[0] + (m[4] ?? 0) * v[1] + (m[5] ?? 0) * v[2],
  (m[6] ?? 0) * v[0] + (m[7] ?? 0) * v[1] + (m[8] ?? 0) * v[2],
];

const XYZ_D65_TO_LINEAR_SRGB = [
  3.2409699419045226, -1.537383177570094, -0.4986107602930034,
  -0.9692436362808796, 1.8759675015077202, 0.04155505740717559,
  0.05563007969699366, -0.20397695888897652, 1.0569715142428786,
];
const XYZ_D50_TO_D65 = [
  0.9554734527042182, -0.023098536874261423, 0.0632593086610217,
  -0.028369706963208136, 1.0099954580058226, 0.021041398966943008,
  0.012314001688319899, -0.020507696433477912, 1.3303659366080753,
];
const LINEAR_P3_TO_XYZ_D65 = [
  0.4865709486482162, 0.26566769316909306, 0.1982172852343625,
  0.2289745640697488, 0.6917385218365064, 0.079286914093745, 0.0,
  0.04511338185890264, 1.043944368900976,
];

const fromXyzD65 = (xyz: Rgb): Rgb => mul(XYZ_D65_TO_LINEAR_SRGB, xyz);

function labToLinearSrgb(L: number, a: number, b: number): Rgb {
  const e = 216 / 24389;
  const k = 24389 / 27;
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const x = fx ** 3 > e ? fx ** 3 : (116 * fx - 16) / k;
  const y = L > k * e ? ((L + 16) / 116) ** 3 : L / k;
  const z = fz ** 3 > e ? fz ** 3 : (116 * fz - 16) / k;
  const d50: Rgb = [
    (x * 0.3457) / 0.3585,
    y,
    (z * (1 - 0.3457 - 0.3585)) / 0.3585,
  ];
  return fromXyzD65(mul(XYZ_D50_TO_D65, d50));
}

function oklabToLinearSrgb(L: number, a: number, b: number): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const polar = (c: number, h: number): readonly [number, number] => [
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
];

function hslToSrgb(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

/** The components of `name(a b c / alpha)` or `name(a, b, c, alpha)`. */
function parts(
  text: string,
): { name: string; args: string[]; alpha: string | undefined } | undefined {
  const m = /^([a-z-]+)\(\s*(.*?)\s*\)$/i.exec(text.trim());
  if (!m) return undefined;
  const body = m[2] ?? "";
  const [main = "", slash] = body.split("/");
  const args = main.split(/[\s,]+/).filter((p) => p !== "");
  let alpha = slash?.trim();
  if (
    alpha === undefined &&
    (m[1] === "rgba" || m[1] === "hsla") &&
    args.length === 4
  ) {
    alpha = args.pop();
  }
  return { name: (m[1] ?? "").toLowerCase(), args, alpha };
}

function hex(text: string): { rgb: Rgb; alpha: number } | undefined {
  const m = /^#([0-9a-f]{3,8})$/i.exec(text.trim());
  const h = m?.[1];
  if (!h || ![3, 4, 6, 8].includes(h.length)) return undefined;
  const full = h.length <= 4 ? [...h].map((c) => c + c).join("") : h;
  const n = (i: number) => Number.parseInt(full.slice(i, i + 2), 16) / 255;
  return { rgb: [n(0), n(2), n(4)], alpha: full.length === 8 ? n(6) : 1 };
}

export function colourToSrgb(text: string): string | undefined {
  const c = parseColour(text);
  return c ? format(c.rgb, c.alpha) : undefined;
}

/** A colour as sRGB components from 0 to 1 and an alpha, or undefined when not understood. */
function parseColour(text: string): { rgb: Rgb; alpha: number } | undefined {
  if (text.trim().toLowerCase() === "transparent")
    return { rgb: [0, 0, 0], alpha: 0 };
  let rgb: Rgb | undefined;
  let alpha = 1;
  const fromHex = hex(text);
  if (fromHex) {
    rgb = fromHex.rgb;
    alpha = fromHex.alpha;
  } else {
    const p = parts(text);
    if (!p) return undefined;
    const a = p.alpha === undefined ? 1 : component(p.alpha, 1);
    if (a === undefined) return undefined;
    alpha = Math.min(1, Math.max(0, a));
    const [x, y, z] = p.args;
    const c = (v: string | undefined, full: number) =>
      v === undefined ? undefined : component(v, full);
    switch (p.name) {
      case "rgb":
      case "rgba": {
        const r = [c(x, 255), c(y, 255), c(z, 255)];
        if (r.some((v) => v === undefined)) return undefined;
        rgb = [(r[0] ?? 0) / 255, (r[1] ?? 0) / 255, (r[2] ?? 0) / 255];
        break;
      }
      case "hsl":
      case "hsla": {
        const h = c(x, 360);
        const s = c(y, 1);
        const l = c(z, 1);
        if (h === undefined || s === undefined || l === undefined)
          return undefined;
        rgb = hslToSrgb(
          ((h % 360) + 360) % 360,
          s > 1 ? s / 100 : s,
          l > 1 ? l / 100 : l,
        );
        break;
      }
      case "lab":
      case "lch": {
        const L = c(x, 100);
        const first = c(y, 150);
        const second = c(z, p.name === "lab" ? 150 : 360);
        if (L === undefined || first === undefined || second === undefined)
          return undefined;
        const [la, lb] =
          p.name === "lab" ? [first, second] : polar(first, second);
        rgb = labToLinearSrgb(L, la, lb).map(encode) as unknown as Rgb;
        break;
      }
      case "oklab":
      case "oklch": {
        const L = c(x, 1);
        const first = c(y, 0.4);
        const second = c(z, p.name === "oklab" ? 0.4 : 360);
        if (L === undefined || first === undefined || second === undefined)
          return undefined;
        const [la, lb] =
          p.name === "oklab" ? [first, second] : polar(first, second);
        rgb = oklabToLinearSrgb(L, la, lb).map(encode) as unknown as Rgb;
        break;
      }
      case "color": {
        const space = (x ?? "").toLowerCase();
        const v = [c(y, 1), c(z, 1), c(p.args[3], 1)];
        if (v.some((n) => n === undefined)) return undefined;
        const t: Rgb = [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0];
        if (space === "srgb") rgb = t;
        else if (space === "srgb-linear") rgb = t.map(encode) as unknown as Rgb;
        else if (space === "display-p3") {
          rgb = fromXyzD65(
            mul(LINEAR_P3_TO_XYZ_D65, [
              decode(t[0]),
              decode(t[1]),
              decode(t[2]),
            ]),
          ).map(encode) as unknown as Rgb;
        } else if (space === "xyz" || space === "xyz-d65") {
          rgb = fromXyzD65(t).map(encode) as unknown as Rgb;
        } else if (space === "xyz-d50") {
          rgb = fromXyzD65(mul(XYZ_D50_TO_D65, t)).map(
            encode,
          ) as unknown as Rgb;
        } else return undefined;
        break;
      }
      default:
        return undefined;
    }
  }
  if (!rgb || rgb.some((v) => !Number.isFinite(v))) return undefined;
  return { rgb, alpha };
}

function format(rgb: Rgb, alpha: number): string {
  const [r, g, b] = rgb.map((v) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255),
  ) as [number, number, number];
  if (alpha >= 1) {
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  }
  return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`;
}

/**
 * `top` laid over `base` at `strength` (0 to 1), as painting it partly transparent would look:
 * one colour, so a painter needs no second pass. Colours this module does not understand (a
 * named colour other than `transparent`) give a CSS `color-mix`, which a canvas also accepts.
 */
export function mixColour(top: string, base: string, strength: number): string {
  const t = parseColour(top);
  const b = parseColour(base);
  if (!t || !b)
    return `color-mix(in srgb, ${top} ${Math.round(strength * 100)}%, ${base})`;
  const over = t.alpha * strength;
  const alpha = over + b.alpha * (1 - over);
  if (alpha <= 0) return format([0, 0, 0], 0);
  const rgb = t.rgb.map(
    (v, i) => (v * over + (b.rgb[i] ?? 0) * b.alpha * (1 - over)) / alpha,
  ) as unknown as Rgb;
  return format(rgb, alpha);
}

/** `colour` at `strength` of its own opacity, to be laid over whatever is behind it. */
export function fadeColour(colour: string, strength: number): string {
  return mixColour(colour, "transparent", strength);
}

/**
 * Black or white, whichever reads better on `colour` (by WCAG contrast); white when the colour
 * is not understood.
 */
export function readableOn(colour: string): string {
  const c = parseColour(colour);
  if (!c) return "#ffffff";
  const [r, g, b] = c.rgb.map(decode) as unknown as Rgb;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast with white (1.05 / (L + 0.05)) against contrast with black ((L + 0.05) / 0.05).
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? "#ffffff" : "#000000";
}
