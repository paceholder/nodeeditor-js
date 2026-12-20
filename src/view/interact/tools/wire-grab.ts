/**
 * Wire grab wiring for a mounted view: tracks the connection the pointer hovers, draws the
 * grab cue for it on the interaction layer. The cue and the reconnect tool share
 * `wireGrabAt`, so they agree; a route handle, which route editing claims first, shows none.
 */
import type { Point } from "../../../core/index.js";
import type { ViewModel } from "../../platform/model-binding.js";
import type { InteractionPainters } from "../../render/paint/interaction-painters.js";
import {
  createWireGrabPainter,
  type WireGrabCue,
} from "../../render/paint/previews/wire-grab.js";
import { wireGrabAt } from "./reconnect-tool.js";
import { routeCursorAt } from "./route-edit-tool.js";
import type { ToolContext, ToolPreview } from "./tool-types.js";

export interface WireGrabDeps {
  readonly model: Pick<ViewModel, "on">;
  /** The tool context now, so options and capability answers are current. */
  readonly context: () => ToolContext;
  readonly preview: () => ToolPreview | null;
  readonly interactionPainters: Pick<InteractionPainters, "add" | "invalidate">;
}

export interface WireGrabWiring {
  /** The pointer moved to `world` with no button held: the cue follows it. */
  track(world: Point<"world">): void;
  /** The pointer left the view: the cue goes. */
  clear(): void;
  /** The interaction options changed: the cue may appear or go. */
  optionsChanged(): void;
  /** Whether a cue is drawn now (it is in world space, so it follows the viewport). */
  visible(): boolean;
  dispose(): void;
}

export function createWireGrabWiring(deps: WireGrabDeps): WireGrabWiring {
  let cue: WireGrabCue | undefined;
  const set = (next: WireGrabCue | undefined): void => {
    const same =
      cue === next ||
      (cue !== undefined &&
        next !== undefined &&
        cue.path === next.path &&
        cue.end === next.end &&
        cue.t === next.t &&
        cue.connection === next.connection &&
        cue.at.x === next.at.x &&
        cue.at.y === next.at.y);
    cue = next;
    if (!same) deps.interactionPainters.invalidate();
  };
  const offs = [
    deps.interactionPainters.add(
      createWireGrabPainter({
        cue: () => cue,
        preview: deps.preview,
        reader: () => deps.context().reader,
      }),
    ),
    // The wire the cue was drawn for may have moved or gone.
    deps.model.on("change", () => set(undefined)),
    deps.model.on("reset", () => set(undefined)),
  ];
  return {
    track(world) {
      const ctx = deps.context();
      // A route handle of a selected connection wins the press (route editing comes
      // before reconnect), so it shows no grab cue.
      if (routeCursorAt(world, ctx) !== undefined) {
        set(undefined);
        return;
      }
      const grab = wireGrabAt(world, ctx);
      set(
        grab && {
          path: grab.path,
          connection: grab.connection,
          kind: grab.kind,
          end: grab.end,
          port: grab.port,
          at: grab.at,
          t: grab.t,
        },
      );
    },
    clear: () => set(undefined),
    optionsChanged: () => set(undefined),
    visible: () => cue !== undefined,
    dispose() {
      for (const off of offs.splice(0)) off();
    },
  };
}
