// A small second view of the main view's own picture: same shape, same area of the graph,
// every node in the same place from corner to corner, only smaller. It is an ordinary
// second view on the same model with no input; this file only keeps its viewport locked to
// the main view's. Screen position = world position * zoom + pan, so shrinking the picture
// by `s` (small width / main width) means zoom * s and pan * s.
import type { ThemeInput, ViewHandle } from "@paceholder/nodeeditor-js/view";

/** Settings that make the small view draw plain rectangles: no titles, ports or painters. */
export const PLAIN_RECTANGLES: ThemeInput = {
  lodOverviewBelow: 1_000,
  lodHidePortsBelow: 1_000,
};
/** The view's own thresholds back, so the zoom decides the detail as in the main view. */
export const AS_MAIN_VIEW: ThemeInput = {
  lodOverviewBelow: 0.15,
  lodHidePortsBelow: 0.25,
};

export interface MinimapFollow {
  /** Re-read both sizes and the main viewport; call after the small view was resized. */
  sync(): void;
  dispose(): void;
}

/**
 * Keep `small` showing what `main` shows. The small box takes the main box's shape:
 * its height follows the main view's height at a fixed width.
 */
export function followMainView(
  main: ViewHandle,
  small: ViewHandle,
  smallBox: HTMLElement,
  width: number,
): MinimapFollow {
  const sync = () => {
    const box = main.element.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const scale = width / box.width;
    smallBox.style.width = `${width}px`;
    smallBox.style.height = `${box.height * scale}px`;
    const { zoom, panX, panY } = main.viewport.get();
    small.viewport.set({
      zoom: zoom * scale,
      panX: panX * scale,
      panY: panY * scale,
    });
  };
  const off = main.on("viewport", sync);
  const watcher = new ResizeObserver(sync);
  watcher.observe(main.element);
  sync();
  return {
    sync,
    dispose() {
      off();
      watcher.disconnect();
    },
  };
}
