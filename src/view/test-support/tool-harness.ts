/**
 * Headless tool harness: drives tools with `ToolInput` sequences against a real
 * model, geometry scene, selection model and router. The effect runner is the real one;
 * only pointer capture, cursor and the viewport are recorded or held in memory.
 */
import {
  type Command,
  createGeometryScene,
  createGraphModel,
  createRouterRegistry,
  type ExecuteResult,
  type GeometryScene,
  type GraphModel,
  type GraphModelOptions,
  type GroupId,
  nodeId,
  type Point,
  type Rejection,
  type RouterRegistry,
  type Vec2,
  type Viewport,
  viewportToWorld,
  worldToViewport,
  zoomAt,
} from "../../core/index.js";
import {
  type ConnSpec,
  graphOps,
  type NodeSpec,
  twoPortNode,
} from "../../core/space/scene/scene-fixtures.js";
import { createEffectRunner } from "../interact/input/effect-runner.js";
import {
  createSelectionModel,
  type SelectionModel,
} from "../interact/selection/selection-model.js";
import { defaultToolSlots } from "../interact/tools/default-tools.js";
import { gestureChangeOf } from "../interact/tools/gesture-change.js";
import type { InteractionOptionsInput } from "../interact/tools/interaction-options.js";
import {
  capabilityProbe,
  createToolContext,
} from "../interact/tools/tool-context.js";
import {
  createToolRouter,
  type GestureChange,
  type RouteResult,
  type ToolRouter,
  type ToolSlot,
} from "../interact/tools/tool-router.js";
import {
  type ChoiceRelease,
  type CursorKind,
  type GestureCancellation,
  type Modifiers,
  NO_MODIFIERS,
  type ToolInput,
  type ToolPreview,
  type ViewportOp,
} from "../interact/tools/tool-types.js";
import {
  createVerdictDriver,
  VERDICT_TOOLS,
} from "../interact/verdicts/verdict-driver.js";
import {
  type VisibleTargets,
  visibleTargets,
} from "../render/paint/level-of-detail.js";
import { rerouteEntry } from "../render/paint/previews/ghost-entries.js";
import type { RouteEditorRegistry } from "../render/registries/route-editor-registry.js";
import { DEFAULT_THEME } from "../render/theme/tokens.js";

export interface HarnessOptions {
  readonly nodes?: readonly NodeSpec[];
  readonly connections?: readonly ConnSpec[];
  readonly model?: GraphModel;
  readonly modelOptions?: GraphModelOptions;
  readonly viewport?: Viewport;
  readonly tools?: readonly ToolSlot[];
  /** Router registry of the scene; default Bezier for every kind. */
  readonly routers?: RouterRegistry;
  /** Route editors the tool context offers. */
  readonly routeEditors?: RouteEditorRegistry;
  readonly options?: InteractionOptionsInput;
  /** Port-hiding zoom (the theme's `lodHidePortsBelow`); omitted keeps ports pickable. */
  readonly hidePortsBelow?: number;
  /** Pretend an app connection chooser is installed. */
  readonly chooser?: boolean;
}

export interface ToolHarness {
  readonly model: GraphModel;
  readonly scene: GeometryScene;
  readonly selection: SelectionModel;
  readonly router: ToolRouter;
  viewport(): Viewport;
  /** Apply a viewport effect directly, as the view's viewport state would. */
  applyViewport(op: ViewportOp): void;
  /** Everything the runner was asked to do, in order. */
  readonly log: {
    readonly commits: Command[];
    readonly submits: ExecuteResult[];
    readonly previews: Array<ToolPreview | null>;
    readonly captures: number[];
    readonly releases: number[];
    readonly cursors: CursorKind[];
    /** Releases handed to the connection chooser. */
    readonly chooses: ChoiceRelease[];
    /** Connection refusals reported to the app during gestures. */
    readonly rejections: Rejection[];
    /** Groups whose title editor a gesture asked for. */
    readonly titleEdits: GroupId[];
  };
  /** Feed one input and execute its effects. */
  send(input: ToolInput): RouteResult;
  /** Gestures the router ended because of a model change, in order. */
  readonly cancellations: GestureCancellation[];
  /**
   * Report a change as if the model had committed it, for origins a local model cannot
   * produce (an external change).
   */
  change(change: GestureChange): RouteResult;
  /** Pointer helpers take world coordinates. */
  down(world: Point<"world">, extra?: PointerExtra): RouteResult;
  move(world: Point<"world">, extra?: PointerExtra): RouteResult;
  up(world: Point<"world">, extra?: PointerExtra): RouteResult;
  key(
    key: string,
    type?: "key-down" | "key-up",
    mods?: Modifiers,
    at?: number,
  ): RouteResult;
  dispose(): void;
}

export interface PointerExtra {
  readonly button?: 0 | 1 | 2;
  /** Held buttons as DOM pointer events report them; omitted: unknown. */
  readonly buttons?: number;
  readonly pointerType?: "mouse" | "touch" | "pen";
  readonly modifiers?: Partial<Modifiers>;
  readonly pointerId?: number;
  /** The event's time in ms; omitted: one more than the last event without one. */
  readonly time?: number;
}

/**
 * A 40x20 node with ports on its left and right edges whose top-left corner is at
 * `(x, y)`. Node positions are body centers, so tests can think in corner coordinates.
 */
/** What the default theme shows at a zoom, with ports hidden below `hidePortsBelow`. */
export function targetsBelow(
  hidePortsBelow: number,
): (zoom: number) => VisibleTargets {
  const theme = { ...DEFAULT_THEME, lodHidePortsBelow: hidePortsBelow };
  return (zoom) => visibleTargets(zoom, theme);
}

export function cornerNode(id: string, x: number, y: number): NodeSpec {
  return twoPortNode(id, x + 20, y + 10);
}

/** Top-left corner of a 40x20 node (inverse of `cornerNode`). */
export function cornerOf(h: ToolHarness, id: string): Vec2 | undefined {
  const p = h.model.reader.getNode(nodeId(id))?.position;
  return p && { x: p.x - 20, y: p.y - 10 };
}

export function createToolHarness(opts: HarnessOptions = {}): ToolHarness {
  const model = opts.model ?? createGraphModel(opts.modelOptions);
  if (!opts.model && (opts.nodes || opts.connections)) {
    const r = model.submit({
      ops: graphOps(opts.nodes ?? [], opts.connections ?? []),
    });
    if (r.status !== "accepted") throw new Error("harness fixture rejected");
  }
  const routers = opts.routers ?? createRouterRegistry();
  const scene = createGeometryScene(model, { routers });
  const selection = createSelectionModel();
  const stopBinding = selection.bindToModel(model);
  let viewport: Viewport = opts.viewport ?? { zoom: 1, panX: 0, panY: 0 };
  const router = createToolRouter(opts.tools ?? defaultToolSlots());
  const context = createToolContext({
    reader: model.reader,
    scene,
    selection,
    viewport: () => viewport,
    can: capabilityProbe(model),
    sizeLimits: model.sizeLimits,
    plan: model.plan,
    ...(opts.options ? { options: opts.options } : {}),
    chooserInstalled: () => opts.chooser === true,
    ...(opts.routeEditors ? { routeEditors: opts.routeEditors } : {}),
    verdictsInstalled: () => model.verdicts !== undefined,
    reroute: (entry, route) =>
      rerouteEntry(entry, route, { reader: model.reader, scene, routers }),
    ...(opts.hidePortsBelow !== undefined
      ? { visibleTargets: targetsBelow(opts.hidePortsBelow) }
      : {}),
  });
  const log: ToolHarness["log"] = {
    commits: [],
    submits: [],
    previews: [],
    captures: [],
    releases: [],
    cursors: [],
    chooses: [],
    rejections: [],
    titleEdits: [],
  };
  function applyViewport(op: ViewportOp): void {
    switch (op.kind) {
      case "panBy":
        viewport = {
          ...viewport,
          panX: viewport.panX + op.dx,
          panY: viewport.panY + op.dy,
        };
        break;
      case "zoomAt": {
        const next = zoomAt(viewport, viewport.zoom * op.factor, op.anchor);
        if (next.ok) viewport = next.value;
        break;
      }
      case "set":
        viewport = op.viewport;
        break;
    }
  }
  // Like the mounted view: pending targets ask the model's validator, and every settled
  // verdict drops cached evaluations and tells a running gesture.
  const verdictDriver = model.verdicts
    ? createVerdictDriver({
        verdicts: model.verdicts,
        plan: model.plan,
        gestureActive: () => VERDICT_TOOLS.has(router.activeTool),
        settled() {
          context.invalidate();
          send({ type: "verdict" });
        },
      })
    : undefined;
  const run = createEffectRunner({
    requestVerdict: (source, target, command) =>
      verdictDriver?.request(source, target, command),
    requestVerdicts: (pairs) => verdictDriver?.requestPairs(pairs),
    rejected: (rejection) => void log.rejections.push(rejection),
    capture: (id) => void log.captures.push(id),
    release: (id) => void log.releases.push(id),
    cursor: (c) => void log.cursors.push(c),
    preview: (p) => void log.previews.push(p),
    commit(command) {
      log.commits.push(command);
      log.submits.push(model.execute(command));
    },
    selection,
    viewport: applyViewport,
    choose: (request) => void log.chooses.push(request),
    editGroupTitle: (group) => void log.titleEdits.push(group),
  });

  // Like the mounted view: every committed change tells the router.
  const cancellations: GestureCancellation[] = [];
  const change = (c: GestureChange): RouteResult =>
    watchEnd(() => {
      const result = router.changed(c, context());
      run(result.effects);
      if (result.cancelled) cancellations.push(result.cancelled);
      return result;
    });
  const stopChanges = model.on(
    "change",
    (e) => void change(gestureChangeOf(e)),
  );

  let time = 0;
  /** Run `step`; when it ends the running gesture, let the verdict driver clean up. */
  const watchEnd = <T>(step: () => T): T => {
    const tool = router.activeTool;
    const generation = router.generation;
    const result = step();
    if (
      tool !== undefined &&
      (router.activeTool === undefined || router.generation !== generation)
    ) {
      verdictDriver?.gestureEnded();
    }
    return result;
  };
  function send(input: ToolInput): RouteResult {
    return watchEnd(() => {
      const result = router.handle(input, context());
      run(result.effects);
      return result;
    });
  }
  const pointer =
    (type: "pointer-down" | "pointer-move" | "pointer-up") =>
    (world: Point<"world">, extra: PointerExtra = {}): RouteResult =>
      send({
        type,
        pointerId: extra.pointerId ?? 1,
        button: extra.button ?? 0,
        world,
        viewport: worldToViewport(viewport, world),
        modifiers: { ...NO_MODIFIERS, ...extra.modifiers },
        time: extra.time ?? time++,
        ...(extra.buttons === undefined ? {} : { buttons: extra.buttons }),
        ...(extra.pointerType ? { pointerType: extra.pointerType } : {}),
      });

  return {
    model,
    scene,
    selection,
    router,
    viewport: () => viewport,
    applyViewport,
    log,
    send,
    cancellations,
    change,
    down: pointer("pointer-down"),
    move: pointer("pointer-move"),
    up: pointer("pointer-up"),
    key: (key, type = "key-down", mods = NO_MODIFIERS, at = time++) =>
      send({ type, key, modifiers: mods, time: at }),
    dispose() {
      verdictDriver?.dispose();
      stopChanges();
      stopBinding();
      selection.dispose();
      scene.dispose();
    },
  };
}

export { viewportToWorld };
