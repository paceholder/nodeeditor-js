/**
 * Model binding.
 *
 * Gives the view a geometry scene over the model, its own or the one of another view of
 * the same model, and turns committed changes into dirty layers. The scene is a derived
 * cache; the model stays the only authority. A shared scene is counted and disposed with
 * its last view; each view looks at it with its own selection order. Classification
 * (design D8):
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
  type ConnectionDirection,
  type ConnectionId,
  createGeometryScene,
  type Endpoint,
  type GeometryRegistry,
  type GeometryScene,
  type RouterRegistry,
  type SceneItemKind,
  type SceneSource,
} from "../../core/index.js";
import type { LayerName } from "./frame-scheduler.js";

/**
 * What a view needs from a model: reads plus committed-change events, and the direction of
 * each connection when the model has a connection direction policy (a `GraphModel` has).
 */
export interface ViewModel extends SceneSource {
  directionOf?(connection: ConnectionId): ConnectionDirection | undefined;
  directionOfProposal?(
    ends: readonly [Endpoint, Endpoint],
    kind: string,
  ): ConnectionDirection | undefined;
}

export interface ModelBinding {
  /** This view's way of looking at the scene: nodes are raised by this view's selection. */
  readonly scene: GeometryScene;
  /**
   * What another view passes as `shareSceneWith` to use this scene. It stays usable while
   * any view of the scene is mounted.
   */
  readonly share: SceneShare;
  /** Stop listening and let go of the scene; the last view to do so disposes it. Safe twice. */
  dispose(): void;
}

/**
 * A geometry scene that several views use, with the registrations it was built from. A view
 * that shares it takes these registrations, so views can never disagree about what the
 * scene holds. It is reference counted: the scene is disposed when the last view lets go.
 */
export interface SceneShare {
  readonly model: ViewModel;
  readonly geometry: GeometryRegistry;
  readonly routers: RouterRegistry;
  readonly zOrder: readonly SceneItemKind[];
  /** Whether some view still uses the scene; once none does it is gone. */
  readonly alive: boolean;
  /** Another use of the scene, to be released with the returned function; undefined once it is gone. */
  acquire(): { readonly scene: GeometryScene; release(): void } | undefined;
}

export interface BindOptions {
  readonly geometry: GeometryRegistry;
  readonly routers: RouterRegistry;
  readonly zOrder: readonly SceneItemKind[];
  /** Nodes drawn and picked above the others: the selected ones. */
  readonly raised?: (id: string) => boolean;
  readonly markDirty: (...layers: readonly LayerName[]) => void;
  /** Something the scene draws from changed: the model, or a geometry or router registration. */
  readonly changed?: () => void;
  /** Use the scene of another view instead of building one; the registrations must be its own. */
  readonly share?: SceneShare;
}

/** The share of a scene a view just built, and the release of that view's own use of it. */
function createShare(
  model: ViewModel,
  scene: GeometryScene,
  parts: Pick<SceneShare, "geometry" | "routers" | "zOrder">,
): { readonly share: SceneShare; readonly release: () => void } {
  let users = 1; // the view that built it
  let gone = false;
  const letGo = (): void => {
    users--;
    if (users === 0) {
      gone = true;
      scene.dispose();
    }
  };
  let ownReleased = false;
  return {
    share: {
      model,
      ...parts,
      get alive() {
        return !gone;
      },
      acquire() {
        if (gone) return undefined;
        users++;
        let released = false;
        return {
          scene,
          release() {
            if (released) return;
            released = true;
            letGo();
          },
        };
      },
    },
    release() {
      if (ownReleased) return;
      ownReleased = true;
      letGo();
    },
  };
}

export function bindModel(
  model: ViewModel,
  options: BindOptions,
): ModelBinding {
  let base: GeometryScene;
  let share: SceneShare;
  let release: () => void;
  if (options.share) {
    if (options.share.model !== model) {
      throw new Error("shareSceneWith needs a view of the same model");
    }
    const lease = options.share.acquire();
    if (!lease) throw new Error("the view to share a scene with is disposed");
    base = lease.scene;
    share = options.share;
    release = lease.release;
  } else {
    // The scene subscribes first, so it is current before any frame is painted.
    base = createGeometryScene(model, {
      registry: options.geometry,
      routers: options.routers,
      zOrder: options.zOrder,
    });
    const built = createShare(model, base, options);
    share = built.share;
    release = built.release;
  }
  const scene = base.withRaised(options.raised);
  const dirty = (): void => {
    options.markDirty("scene");
    options.changed?.();
  };
  const offs = [
    model.on("change", dirty),
    model.on("reset", dirty),
    options.geometry.onChange(dirty),
    options.routers.onChange(dirty),
  ];
  let disposed = false;
  return {
    scene,
    share,
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const off of offs) off();
      release();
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
