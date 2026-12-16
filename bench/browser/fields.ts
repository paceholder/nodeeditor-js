/**
 * An HTML input field over every node in view, attached and removed as the view moves:
 * what app code does to show controls on a large graph. The cells in view come from the
 * fixture's grid, so no per-move scan of all nodes is needed. Below `FIELDS_MIN_ZOOM` the
 * fields would be unreadable, so none are attached, as an app would also decide.
 */
import type { NodeId } from "@paceholder/nodeeditor-js";
import type { OverlayHandle, ViewHandle } from "@paceholder/nodeeditor-js/view";
import {
  type FixtureSpec,
  fixtureNodeId,
  gridColumns,
} from "../fixtures/fixture-specs.js";
import { VIEW_SIZE } from "./harness.js";

export const FIELDS_MIN_ZOOM = 0.4;
const FIELD_WIDTH = 120;

export function attachFields(view: ViewHandle, spec: FixtureSpec): () => void {
  const cols = gridColumns(spec);
  const rows = Math.ceil(spec.nodes / cols);
  const attached = new Map<number, OverlayHandle>();
  const sync = (): void => {
    const { zoom, panX, panY } = view.viewport.get();
    const wanted = new Set<number>();
    if (zoom >= FIELDS_MIN_ZOOM) {
      // One cell of margin on every side covers the jitter of the node positions.
      const cell = spec.pitch * zoom;
      const c0 = Math.max(0, Math.floor(-panX / cell) - 1);
      const c1 = Math.min(
        cols - 1,
        Math.floor((VIEW_SIZE.width - panX) / cell) + 1,
      );
      const r0 = Math.max(0, Math.floor(-panY / cell) - 1);
      const r1 = Math.min(
        rows - 1,
        Math.floor((VIEW_SIZE.height - panY) / cell) + 1,
      );
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const index = r * cols + c;
          if (index < spec.nodes) wanted.add(index);
        }
    }
    for (const [index, handle] of attached)
      if (!wanted.has(index)) {
        handle.dispose();
        attached.delete(index);
      }
    for (const index of wanted)
      if (!attached.has(index)) {
        const field = document.createElement("div");
        field.style.width = `${FIELD_WIDTH}px`;
        const input = document.createElement("input");
        input.value = "value";
        input.style.cssText = "width:100%;box-sizing:border-box";
        field.append(input);
        attached.set(
          index,
          view.overlay.attach(field, {
            kind: "node",
            node: fixtureNodeId(index) as NodeId,
            placement: "center",
            scale: true,
          }),
        );
      }
  };
  const off = view.on("viewport", sync);
  sync();
  return () => {
    off();
    for (const handle of attached.values()) handle.dispose();
    attached.clear();
  };
}
