/**
 * Wire grab wiring for a mounted view: tracks the connection the pointer hovers, draws the
 * grab cue for it on the interaction layer, and gives the hover cursor. The cue, the
 * reconnect tool and the cursor share `wireGrabAt`, so they agree.
 */
import type { Point } from "../../../core/index.js";
import type { ViewModel } from "../../platform/model-binding.js";
import type { InteractionLayer } from "../../render/paint/interaction-layer.js";
import {
  createWireGrabPainter,
  type WireGrabCue,
} from "../../render/paint/previews/wire-grab.js";
import { reconnectCursorAt, wireGrabAt } from "./reconnect-tool.js";
import type { CursorKind, ToolContext, ToolPreview } from "./tool-types.js";

export interface WireGrabDeps {
  readonly model: Pick<ViewModel, "on">;
  /** The tool context now, so options and capability answers are current. */
  readonly context: () => ToolContext;
  readonly preview: () => ToolPreview | null;
  readonly interaction: Pick<InteractionLayer, "add" | "invalidate">;
}

export interface WireGrabWiring {
  /** `grab` while the pointer is over a connection that can be pulled, else undefined. */
  cursorAt(world: Point<"world">): CursorKind | undefined;
  /** The pointer left the view: the cue goes. */
  clear(): void;
  /** The tool options changed: the cue may appear or go. */
  optionsChanged(): void;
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
        cue.until === next.until &&
        cue.connection === next.connection &&
        cue.at.x === next.at.x &&
        cue.at.y === next.at.y);
    cue = next;
    if (!same) deps.interaction.invalidate();
  };
  const offs = [
    deps.interaction.add(
      createWireGrabPainter({ cue: () => cue, preview: deps.preview }),
    ),
    // The wire the cue was drawn for may have moved or gone.
    deps.model.on("change", () => set(undefined)),
    deps.model.on("reset", () => set(undefined)),
  ];
  return {
    cursorAt(world) {
      const grab = wireGrabAt(world, deps.context());
      set(
        grab && {
          path: grab.path,
          connection: grab.connection,
          kind: grab.kind,
          end: grab.end,
          until: grab.until,
          at: grab.at,
        },
      );
      return reconnectCursorAt(world, deps.context());
    },
    clear: () => set(undefined),
    optionsChanged: () => set(undefined),
    dispose() {
      for (const off of offs.splice(0)) off();
    },
  };
}
