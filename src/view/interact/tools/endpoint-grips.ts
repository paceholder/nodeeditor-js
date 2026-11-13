/**
 * Endpoint grip wiring for a mounted view: adds the grip painter to the interaction layer
 * over the view's selection and active preview, and repaints that layer when the selection,
 * the model or the tool options change. The painter, the reconnect tool and the hover
 * cursor share `endpoint-grip.ts` and `reconnectGripsOf`, so they agree.
 */
import type { Point } from "../../../core/index.js";
import type { ViewModel } from "../../platform/model-binding.js";
import type { InteractionLayer } from "../../render/paint/interaction-layer.js";
import { createEndpointGripPainter } from "../../render/paint/previews/endpoint-grip.js";
import type { SelectionModel } from "../selection/selection-model.js";
import { reconnectCursorAt, reconnectGripsOf } from "./reconnect-tool.js";
import type { CursorKind, ToolContext, ToolPreview } from "./tool-types.js";

export interface EndpointGripsDeps {
  readonly model: Pick<ViewModel, "on">;
  readonly selection: Pick<SelectionModel, "on">;
  /** The tool context now, so options and capability answers are current. */
  readonly context: () => ToolContext;
  readonly preview: () => ToolPreview | null;
  readonly interaction: Pick<InteractionLayer, "add" | "invalidate">;
}

export interface EndpointGripWiring {
  /** Whether a grip is drawn now (they are in world space, so they follow the viewport). */
  visible(): boolean;
  /** `grab` over a grip, else undefined. */
  cursorAt(world: Point<"world">): CursorKind | undefined;
  /** The tool options changed: grips may appear or go. */
  optionsChanged(): void;
  dispose(): void;
}

export function createEndpointGripWiring(
  deps: EndpointGripsDeps,
): EndpointGripWiring {
  const grips = () => reconnectGripsOf(deps.context());
  const offs = [
    deps.interaction.add(
      createEndpointGripPainter({ grips, preview: deps.preview }),
    ),
    deps.selection.on(() => deps.interaction.invalidate()),
    // The connection's ends, or the capability to edit it, may have changed.
    deps.model.on("change", () => deps.interaction.invalidate()),
    deps.model.on("reset", () => deps.interaction.invalidate()),
  ];
  return {
    visible: () => grips() !== undefined,
    cursorAt: (world) => reconnectCursorAt(world, deps.context()),
    optionsChanged: () => deps.interaction.invalidate(),
    dispose() {
      for (const off of offs.splice(0)) off();
    },
  };
}
