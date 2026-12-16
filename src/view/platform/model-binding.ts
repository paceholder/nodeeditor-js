/**
 * Model binding.
 *
 * Creates the view's own geometry scene over the model and turns committed changes into
 * dirty layers. The scene is a derived cache the view owns; the model stays the only
 * authority. Classification (design D8):
 *
 * - geometry, content and status changes all dirty the `scene` layer only; whether the
 *   geometry scene recomputes is its own decision (it refreshes just the cached record
 *   for label/status edits, so those never recompute geometry);
 * - a `reset` (whole-document replacement), geometry registrations and route
 *   registrations dirty `scene` too (a route change recomputes only that kind's paths,
 *   with no model change, the rule that route-only edits keep topology);
 * - theme and viewport changes never reach this module, so they cannot touch geometry.
 */
import {
  createGeometryScene,
  type GeometryRegistry,
  type GeometryScene,
  type RouteRegistry,
  type SceneLayer,
  type SceneSource,
} from "../../core/index.js";
import type { LayerName } from "./frame-scheduler.js";

/** What a view needs from a model: reads plus committed-change events. */
export type ViewModel = SceneSource;

export interface ModelBinding {
  readonly scene: GeometryScene;
  /** Stop listening and release the scene. Safe to call twice. */
  dispose(): void;
}

export interface BindOptions {
  readonly geometry: GeometryRegistry;
  readonly routes: RouteRegistry;
  readonly zOrder: readonly SceneLayer[];
  /** Nodes drawn and picked above the others: the selected ones. */
  readonly raised?: (id: string) => boolean;
  readonly markDirty: (...layers: readonly LayerName[]) => void;
}

export function bindModel(
  model: ViewModel,
  options: BindOptions,
): ModelBinding {
  // The scene subscribes first, so it is current before any frame is painted.
  const scene = createGeometryScene(model, {
    registry: options.geometry,
    routes: options.routes,
    layerOrder: options.zOrder,
    ...(options.raised ? { raised: options.raised } : {}),
  });
  const dirty = (): void => options.markDirty("scene");
  const offs = [
    model.on("change", dirty),
    model.on("reset", dirty),
    options.geometry.onChange(dirty),
    options.routes.onChange(dirty),
  ];
  let disposed = false;
  return {
    scene,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const off of offs) off();
      scene.dispose();
    },
  };
}

/** IDs of the entities a committed patch removed; tools and choices cancel on them. */
export function removedIds(
  ops: ReadonlyArray<{ op: string; record?: { id: string } }>,
): string[] {
  return ops.flatMap((o) =>
    o.op === "remove" && o.record ? [o.record.id] : [],
  );
}
