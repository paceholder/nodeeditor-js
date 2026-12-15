/**
 * Read theme tokens from CSS custom properties (`--nodeeditor-node-fill`) set on the view's element or
 * inherited from above it. Colours go through a probe element, so `var()`, `color-mix()` and
 * `light-dark()` arrive resolved for the colour scheme the view sits in, and are then
 * converted to sRGB by plain arithmetic (`colour.ts`), the one form that the canvas and the
 * asset service accept everywhere; nothing is read back from a canvas. Numbers, the dash
 * pattern and the port shape are parsed from the property's text and checked against the
 * token's range, the font by the browser. A property that is undefined or not valid for its
 * token is skipped.
 *
 * A colour is valid when it does not depend on the colour the probe inherits: it is resolved
 * twice, under two different inherited colours, and the answers must agree. A property that is
 * undefined or not a colour, or that says `currentColor`, answers with the inherited colour
 * and so differs.
 *
 * Reading costs one comparison of the raw property texts and the media that decide the colour
 * scheme; the probe runs only when something differs from the last read. The probe is one
 * hidden element that lives as long as the reader, so a read writes no DOM of its own.
 */
import { colourToSrgb } from "./colour.js";
import {
  CSS_TOKENS,
  inRange,
  parseCssDash,
  parseCssNumber,
  parseGridPattern,
  parsePortShape,
} from "./token-registry.js";
import type { ThemeInput } from "./tokens.js";

/** The media that decide the used colour scheme or contrast; the watcher listens to the same. */
export const THEME_MEDIA = [
  "(prefers-color-scheme: dark)",
  "(prefers-contrast: more)",
  "(forced-colors: active)",
] as const;

const HOLDERS = ["#0a0b0c", "#f4f3f2"] as const;

export interface CssThemeReader {
  /**
   * The tokens the CSS defines now, or `undefined` when nothing the view reads differs from the
   * last call. The first call always answers.
   */
  read(): ThemeInput | undefined;
  /** Remove the probe from the page. */
  dispose(): void;
}

export function createCssThemeReader(root: HTMLElement): CssThemeReader {
  let signature: string | undefined;
  let probes: { holder: HTMLElement; probe: HTMLElement } | undefined;

  /** The hidden element a colour is resolved on, made on the first read that needs it. */
  const probeOf = (): { holder: HTMLElement; probe: HTMLElement } => {
    if (probes) return probes;
    const holder = root.ownerDocument.createElement("div");
    holder.setAttribute("aria-hidden", "true");
    holder.dataset.neProbe = "";
    holder.style.cssText =
      "position:absolute;width:0;height:0;visibility:hidden;pointer-events:none";
    const probe = root.ownerDocument.createElement("div");
    holder.append(probe);
    root.append(holder);
    probes = { holder, probe };
    return probes;
  };

  return {
    read() {
      const win = root.ownerDocument.defaultView;
      if (!win || !root.isConnected) return undefined;
      const style = win.getComputedStyle(root);
      const texts = CSS_TOKENS.map((t) => style.getPropertyValue(t.css).trim());
      // `light-dark()` keeps its text when the used colour scheme flips, and the computed
      // `color-scheme` keeps its text when the system scheme decides it, so the media that
      // decide it go into the comparison too.
      const media = THEME_MEDIA.map((q) =>
        win.matchMedia?.(q).matches ? "1" : "0",
      );
      const next = `${style.colorScheme}\u0000${media.join("")}\u0000${texts.join("\u0000")}`;
      if (next === signature) return undefined;
      signature = next;

      const { holder, probe } = probeOf();
      const probeStyle = win.getComputedStyle(probe);
      const out: Record<string, unknown> = {};

      // Colours: resolve every defined one under the first holder colour, then under the
      // second; a colour counts when the two answers are the same.
      const colours = CSS_TOKENS.filter(
        (t, i) => t.kind === "color" && (texts[i] ?? "") !== "",
      );
      const first = new Map<string, string>();
      HOLDERS.forEach((holderColour, pass) => {
        holder.style.color = holderColour;
        for (const spec of colours) {
          probe.style.color = `var(${spec.css})`;
          const resolved = probeStyle.color;
          if (pass === 0) first.set(spec.key, resolved);
          else if (resolved !== "" && resolved === first.get(spec.key)) {
            const srgb = colourToSrgb(resolved);
            if (srgb !== undefined) out[spec.key] = srgb;
          }
        }
      });

      CSS_TOKENS.forEach((spec, i) => {
        const text = texts[i] ?? "";
        if (text === "" || spec.kind === "color") return;
        switch (spec.kind) {
          case "number": {
            const n = parseCssNumber(text);
            if (n !== undefined && inRange(spec, n)) out[spec.key] = n;
            return;
          }
          case "font": {
            probe.style.font = "";
            probe.style.font = text;
            if (probe.style.font !== "") out[spec.key] = text;
            return;
          }
          case "dash": {
            const d = parseCssDash(text);
            if (d !== undefined) out[spec.key] = d;
            return;
          }
          case "portShape": {
            const shape = parsePortShape(text);
            if (shape !== undefined) out[spec.key] = shape;
            return;
          }
          case "gridPattern": {
            const pattern = parseGridPattern(text);
            if (pattern !== undefined) out[spec.key] = pattern;
            return;
          }
        }
      });
      return out as ThemeInput;
    },
    dispose() {
      probes?.holder.remove();
      probes = undefined;
    },
  };
}
