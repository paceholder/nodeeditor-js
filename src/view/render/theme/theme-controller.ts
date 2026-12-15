/**
 * The theme of one view: the layers (built-in default, the page's CSS custom properties, the
 * app's code), the reading and watching of the page, and the loading of the theme's font. The
 * view asks it for the current theme and tells it what the app set; it says when the result
 * changed or when a repaint is due. It owns no canvas and no layer of the view.
 */
import { createCssThemeReader } from "./css-theme.js";
import { watchCssTheme } from "./css-theme-watch.js";
import {
  composeTheme,
  mergePatches,
  sameTheme,
  type ThemeInput,
  type ThemeTokens,
} from "./tokens.js";

export interface ThemeControllerOptions {
  /** The view's own element: where the custom properties are read and the page is watched. */
  readonly root: HTMLElement;
  /** The `theme` option of the mount: the first patch of the code layer. */
  readonly initial: ThemeInput | undefined;
  /** `false` leaves the CSS layer out. */
  readonly cssTheme: boolean;
  /** The effective theme changed: repaint, and tell the app. */
  readonly changed: (theme: ThemeTokens) => void;
  /** Repaint without a change of the theme (a font arrived). */
  readonly repaint: () => void;
}

export interface ThemeController {
  current(): ThemeTokens;
  /** Add a code patch; with `replace` the earlier code patches are dropped first. */
  setCode(patch: ThemeInput, replace?: boolean): void;
  /** Read the page again; does nothing when nothing the view reads has changed. */
  refresh(): void;
  dispose(): void;
}

export function createThemeController(
  options: ThemeControllerOptions,
): ThemeController {
  const { root } = options;
  const doc = root.ownerDocument;
  const reader = options.cssTheme ? createCssThemeReader(root) : undefined;
  let cssLayer: ThemeInput = reader?.read() ?? {};
  let codeLayer: ThemeInput = mergePatches({}, options.initial ?? {});
  let theme = composeTheme(cssLayer, codeLayer);
  let disposed = false;

  /** A web font that only the canvas uses is never fetched on its own: ask for it. */
  let requestedFont: string | undefined;
  const requestFont = (): void => {
    if (!doc.fonts || requestedFont === theme.font) return;
    requestedFont = theme.font;
    doc.fonts.load(theme.font).then(
      () => !disposed && options.repaint(),
      () => undefined,
    );
  };
  const onFontsLoaded = (): void => options.repaint();
  doc.fonts?.addEventListener("loadingdone", onFontsLoaded);
  requestFont();

  const recompute = (): void => {
    const next = composeTheme(cssLayer, codeLayer);
    if (sameTheme(next, theme)) return;
    theme = next;
    requestFont();
    options.changed(theme);
  };
  const refresh = (): void => {
    const css = reader?.read();
    if (css === undefined) return;
    cssLayer = css;
    recompute();
  };
  const watch = reader ? watchCssTheme(root, refresh) : undefined;

  return {
    current: () => theme,
    setCode(patch, replace) {
      codeLayer = mergePatches(replace ? {} : codeLayer, patch);
      recompute();
    },
    refresh,
    dispose() {
      disposed = true;
      watch?.dispose();
      reader?.dispose();
      doc.fonts?.removeEventListener("loadingdone", onFontsLoaded);
    },
  };
}
