/**
 * The view's minimap: placement, visibility and the picture it paints. It owns a small box
 * over a corner of the view, made when the minimap is first shown, and gives the layer
 * painter its own size, viewport and theme: the main view's viewport scaled down by the
 * box's width over the view's width (`mirrorViewport`), the overview level at every zoom, and
 * a state with no selection, hover or previews, so a node being dragged stays at rest until
 * the drag is committed. It never builds scene data of its own.
 */
import type { Viewport } from "../core/index.js";
import {
  createMinimapBox,
  type MinimapBox,
  type MinimapCorner,
} from "./platform/dom/minimap-box.js";
import { mirrorViewport } from "./platform/minimap-viewport.js";
import {
  EMPTY_VIEW_STATE,
  type ViewState,
} from "./render/paint/scene-layer.js";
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

  const visible = (): boolean => shown && placement !== "none";

  const colours = (): void => {
    const theme = mergeTheme(env.theme(), patch);
    box?.paintBox(theme.minimapFill, theme.minimapStroke);
  };
  /** Make the box when the minimap is first shown; hide it while it is not. */
  const sync = (): void => {
    if (visible()) {
      if (!box) {
        box = createMinimapBox(env.parent, env.canvas);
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
      const main = env.size();
      if (!visible() || !box || !main) return undefined;
      const mirror = mirrorViewport(env.viewport(), main, width);
      if (!mirror) return undefined;
      const dpr = env.dpr();
      box.resize(mirror.width, mirror.height, dpr);
      return {
        size: { width: mirror.width, height: mirror.height, dpr },
        viewport: mirror.viewport,
        // The overview level at every zoom: no painters, titles or ports.
        theme: {
          ...mergeTheme(env.theme(), patch),
          lodOverviewBelow: Number.POSITIVE_INFINITY,
        },
        state: EMPTY_VIEW_STATE,
      };
    },
    get active() {
      return visible();
    },
    themeChanged: colours,
    dispose() {
      box?.destroy();
      box = undefined;
    },
  };
}
