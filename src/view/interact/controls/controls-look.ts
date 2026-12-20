/**
 * The default look of the controls panel: the view's own theme, so the buttons match the
 * nodes in light and dark and follow `setTheme` and the page's custom properties.
 *
 * The colours go on the view's overlay element as CSS custom properties, and one small
 * stylesheet per document uses them under `:where(...)`, which has no specificity: any rule
 * of the app on the stable class names wins, without `!important`. Both renderings of the
 * panel (plain DOM and React) call this on mount; nothing happens at import time.
 */
import { resolveTheme } from "../../render/theme/resolve-style.js";
import type { ThemeTokens } from "../../render/theme/tokens.js";

/** The view parts the look reads. */
export interface ControlsLookTarget {
  readonly overlayElement: HTMLElement;
  theme(): ThemeTokens;
  on(event: "theme", handler: () => void): () => void;
}

const STYLE_ID = "nodeeditor-controls-look";

const BUTTON = ":where(.nodeeditor-controls__button)";

const RULES = `
${BUTTON} {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  margin: 0;
  color: var(--nodeeditor-controls-text);
  background: var(--nodeeditor-controls-fill);
  border: 1px solid var(--nodeeditor-controls-border);
  border-radius: var(--nodeeditor-controls-radius);
  box-shadow: 0 1px 3px var(--nodeeditor-controls-shadow);
  cursor: pointer;
}
${BUTTON}:hover:not(:disabled) {
  background: var(--nodeeditor-controls-hover);
}
${BUTTON}:focus-visible {
  outline: 2px solid var(--nodeeditor-controls-accent);
  outline-offset: 1px;
}
${BUTTON}[aria-pressed="true"] {
  color: var(--nodeeditor-controls-accent);
  border-color: var(--nodeeditor-controls-accent);
}
${BUTTON}:disabled {
  cursor: default;
  opacity: 0.4;
}
`;

function ensureStylesheet(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = RULES;
  doc.head.append(style);
}

function applyColours(target: ControlsLookTarget): void {
  const t = resolveTheme(target.theme());
  const set = (name: string, value: string) =>
    target.overlayElement.style.setProperty(
      `--nodeeditor-controls-${name}`,
      value,
    );
  set("fill", t.nodeFill);
  set("text", t.textColor);
  set("border", t.nodeStroke);
  set("accent", t.selectionColor);
  set("shadow", t.nodeShadowColor);
  set("radius", `${Math.min(t.nodeRadius, 8)}px`);
  set("hover", `color-mix(in srgb, ${t.textColor} 12%, ${t.nodeFill})`);
}

/** Give the panel of `target` the theme's look; returns a function that stops following it. */
export function applyControlsLook(target: ControlsLookTarget): () => void {
  ensureStylesheet(target.overlayElement.ownerDocument);
  applyColours(target);
  return target.on("theme", () => applyColours(target));
}
