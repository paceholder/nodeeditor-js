/**
 * The view's minimap: placement, visibility and the picture it paints. It owns a small box
 * over a corner of the view, made when the minimap is first shown. The picture is the whole
 * document fitted into the box (`fitMinimap`) at the overview level at every zoom, with a
 * state with no selection, hover or previews, so a node being dragged stays at rest until the
 * drag is committed; the area the main view shows is a frame element placed over it, so
 * moving the frame repaints no node. The nodes are painted again only when the picture's fit,
 * the box's size, the theme or the model changes. It never builds scene data of its own and
 * keeps no viewport of its own; its pointer input only moves the main view's viewport.
 */

import type { Rect, Viewport } from "../core/index.js";
import {
  createMinimapBox,
  type MinimapBox,
  type MinimapCorner,
} from "./platform/dom/minimap-box.js";
import { attachMinimapInput } from "./platform/dom/minimap-input.js";
import {
  fitArea,
  fitMinimap,
  type MinimapFit,
} from "./platform/minimap-fit.js";
import {
  EMPTY_VIEW_STATE,
  type ViewState,
} from "./render/paint/scene-layer.js";
import { minimapColors } from "./render/theme/resolve-style.js";
import {
  mergeTheme,
  type ThemeInput,
  type ThemeTokens,
} from "./render/theme/tokens.js";
import type {
  MinimapHandle,
  MinimapOptions,
  MinimapPlacement,
} from "./view-types.js";

const DEFAULT_INSET = 12;
const DEFAULT_WIDTH = 200;

export interface MinimapEnv {
  readonly options: MinimapOptions | false | undefined;
  /** The view's element, which holds the box. */
  readonly parent: HTMLElement;
  /** The canvas the layer painter paints the minimap on. */
  readonly canvas: HTMLCanvasElement;
  readonly viewport: () => Viewport;
  /** Move the main view's viewport at once. */
  readonly setViewport: (viewport: Viewport) => void;
  /** Ease the main view's viewport to a target (jumps with reduced motion). */
  readonly ease: (viewport: Viewport) => void;
  /** A box holding the whole document; undefined when the model is empty. */
  readonly bounds: () => Rect<"world"> | undefined;
  /** CSS size of the view; undefined while it has none. */
  readonly size: () => { width: number; height: number } | undefined;
  readonly dpr: () => number;
  readonly theme: () => ThemeTokens;
  /** Ask for a paint of the minimap layer. */
  readonly repaint: () => void;
}

export interface Minimap {
  readonly handle: MinimapHandle;
  /** The picture to paint now; undefined while the minimap is not shown or the view has no size. */
  picture():
    | {
        readonly size: { width: number; height: number; dpr: number };
        readonly viewport: Viewport;
        readonly theme: ThemeTokens;
        readonly state: ViewState;
      }
    | undefined;
  /** Whether a change of the view's viewport, size, theme or model needs a repaint of it. */
  readonly active: boolean;
  /** The view's viewport moved: the frame follows, and the picture repaints if its fit changed. */
  follow(): void;
  /** The view's theme changed: the box's colours follow. */
  themeChanged(): void;
  dispose(): void;
}

export function createMinimap(env: MinimapEnv): Minimap {
  const given = env.options || undefined;
  let inset = given?.inset ?? DEFAULT_INSET;
  let width = given?.width ?? DEFAULT_WIDTH;
  let patch: ThemeInput = given?.theme ?? {};
  let placement: MinimapPlacement = given
    ? (given.placement ?? "bottom-right")
    : "none";
  let shown = true;
  let box: MinimapBox | undefined;
  /** The fitted area held still while a drag runs. */
  let held: Rect<"world"> | undefined;
  let holding = false;
  let detach: (() => void) | undefined;
  /** The fit the nodes were last painted with. */
  let painted: MinimapFit | undefined;

  const visible = (): boolean => shown && placement !== "none";

  const colours = (): void => {
    const c = minimapColors(mergeTheme(env.theme(), patch));
    box?.paintBox(c.fill, c.stroke);
    box?.paintFrame(c.frameFill, c.frameStroke);
  };
  /** The picture as it is now. */
  const layout = (): MinimapFit | undefined => {
    const main = env.size();
    if (!visible() || !box || !main) return undefined;
    const view = env.viewport();
    const area = holding && held ? held : fitArea(view, main, env.bounds());
    return fitMinimap(view, main, width, area);
  };
  const sameFit = (a: MinimapFit, b: MinimapFit): boolean =>
    a.width === b.width &&
    a.height === b.height &&
    a.viewport.zoom === b.viewport.zoom &&
    a.viewport.panX === b.viewport.panX &&
    a.viewport.panY === b.viewport.panY;
  /** Make the box when the minimap is first shown; hide it while it is not. */
  const sync = (): void => {
    if (visible()) {
      if (!box) {
        box = createMinimapBox(env.parent, env.canvas);
        detach = attachMinimapInput({
          element: box.element,
          fit: layout,
          hold(next) {
            holding = next;
            const main = env.size();
            held =
              next && main
                ? fitArea(env.viewport(), main, env.bounds())
                : undefined;
            if (!next) followView();
          },
          viewport: { get: env.viewport, set: env.setViewport },
          size: () => env.size() ?? { width: 0, height: 0 },
          ease: env.ease,
        });
        colours();
      }
      box.element.style.display = "";
      box.place(placement as MinimapCorner, inset);
    } else if (box) {
      box.element.style.display = "none";
    }
    env.repaint();
  };
  sync();

  function followView(): void {
    const fit = layout();
    if (!fit) return;
    box?.setFrame(fit.frame, fit.width, fit.height);
    if (!painted || !sameFit(painted, fit)) env.repaint();
  }

  return {
    handle: {
      placement: () => placement,
      setPlacement(next) {
        if (next === placement) return;
        placement = next;
        sync();
      },
      visible,
      setVisible(next) {
        if (next === shown) return;
        shown = next;
        sync();
      },
      setOptions(next) {
        const given = next || undefined;
        inset = given?.inset ?? DEFAULT_INSET;
        width = given?.width ?? DEFAULT_WIDTH;
        patch = given?.theme ?? {};
        placement = given ? (given.placement ?? "bottom-right") : "none";
        colours();
        sync();
      },
    },
    picture() {
      const fit = layout();
      if (!fit || !box) return undefined;
      const dpr = env.dpr();
      box.resize(fit.width, fit.height, dpr);
      box.setFrame(fit.frame, fit.width, fit.height);
      painted = fit;
      return {
        size: { width: fit.width, height: fit.height, dpr },
        viewport: fit.viewport,
        // The overview level at every zoom: no painters, titles or ports.
        theme: {
          ...mergeTheme(env.theme(), patch),
          lodOverviewBelow: Number.POSITIVE_INFINITY,
        },
        state: EMPTY_VIEW_STATE,
      };
    },
    follow: followView,
    get active() {
      return visible();
    },
    themeChanged: colours,
    dispose() {
      detach?.();
      detach = undefined;
      box?.destroy();
      box = undefined;
    },
  };
}
