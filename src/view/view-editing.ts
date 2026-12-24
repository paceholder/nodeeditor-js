/**
 * Editing wiring for a mounted view (D10): selection, the command
 * registry, tool routing and the DOM input adapter, built over the view's scene and
 * viewport. `mountView` owns the lifetime; this module owns nothing global.
 */

import {
  type Command,
  err,
  type GeometryScene,
  type GraphReader,
  type GroupId,
  type PlanResult,
  type Rect,
  type Rejection,
  type RouterRegistry,
  rejectionOf,
  type VerdictService,
  type Viewport,
} from "../core/index.js";
import { choiceVerification } from "./interact/choice/choice-verification.js";
import {
  attachClipboardEvents,
  type ClipboardEvents,
} from "./interact/clipboard/clipboard-events.js";
import {
  type ClipboardService,
  createClipboardService,
} from "./interact/clipboard/clipboard-service.js";
import {
  fragmentOptionsOf,
  systemClipboardOf,
  UNBOUND_CLIPBOARD,
  type ViewClipboard,
} from "./interact/clipboard/view-clipboard.js";
import { registerBuiltinCommands } from "./interact/commands/builtin-commands.js";
import {
  type CommandRegistry,
  createCommandRegistry,
} from "./interact/commands/command-registry.js";
import {
  type EditableModel,
  isEditable,
} from "./interact/commands/editable-model.js";
import {
  createKeymap,
  DEFAULT_KEYMAP,
  detectPlatform,
} from "./interact/commands/keymap.js";
import { observeConnectionRejections } from "./interact/commands/rejection-events.js";
import {
  createViewCommands,
  type ViewCommandOutcome,
  type ViewCommands,
} from "./interact/commands/view-commands.js";
import {
  DEFAULT_FIT_MAX_ZOOM,
  type FitOptions,
} from "./interact/commands/view-fit.js";
import {
  createZoomCommands,
  type ZoomCommands,
} from "./interact/commands/zoom-commands.js";
import type { ViewEventMap } from "./interact/context-menu/context-menu-types.js";
import {
  createHoverTracker,
  type HoverTracker,
} from "./interact/hover/hover-tracker.js";
import type { HoverTarget } from "./interact/hover/hover-types.js";
import { attachDomInput, type DomInput } from "./interact/input/dom-input.js";
import {
  createViewEvents,
  type ViewEvents,
} from "./interact/input/view-events.js";
import {
  createViewLock,
  LOCKED,
  VIEW_LOCKED,
} from "./interact/lock/view-lock.js";
import {
  createGroupTitleEditor,
  type GroupTitleEditor,
} from "./interact/overlay/group-title-editor.js";
import type { OverlayHost } from "./interact/overlay/overlay-host.js";
import type { SelectionModel } from "./interact/selection/selection-model.js";
import { defaultToolSlots } from "./interact/tools/default-tools.js";
import { gestureChangeOf } from "./interact/tools/gesture-change.js";
import {
  type InteractionOptions,
  type InteractionOptionsInput,
  resolveInteractionOptions,
} from "./interact/tools/interaction-options.js";
import { createResizeHandles } from "./interact/tools/resize-handles.js";
import { routeCursorAt } from "./interact/tools/route-edit-tool.js";
import {
  capabilityProbe,
  createToolContext,
  sizeLimitsOf,
} from "./interact/tools/tool-context.js";
import { createToolRouter } from "./interact/tools/tool-router.js";
import type { ToolPreview } from "./interact/tools/tool-types.js";
import { createWireGrabWiring } from "./interact/tools/wire-grab.js";
import {
  createVerdictDriver,
  VERDICT_TOOLS,
  type VerdictDriver,
} from "./interact/verdicts/verdict-driver.js";
import type { FrameClock } from "./platform/frame-scheduler.js";
import { removedIds, type ViewModel } from "./platform/model-binding.js";
import type { ViewRect } from "./platform/view-rect.js";
import { createViewportAnimator } from "./platform/viewport-animator.js";
import type { ViewportState } from "./platform/viewport-state.js";
import type { ResolvedZoomLimits } from "./platform/zoom-limits.js";
import type { InteractionPainters } from "./render/paint/interaction-painters.js";
import type { VisibleTargets } from "./render/paint/level-of-detail.js";
import { rerouteEntry } from "./render/paint/previews/ghost-entries.js";
import type { RouteEditorRegistry } from "./render/registries/route-editor-registry.js";
import type { ThemeTokens } from "./render/theme/tokens.js";
import {
  attachViewConnectionChoice,
  type ViewConnectionChoice,
} from "./view-connection-choice.js";
import {
  createViewContextMenu,
  type ViewContextMenu,
} from "./view-context-menu.js";
import type { InputOptions } from "./view-types.js";

export interface EditingDeps {
  readonly root: HTMLElement;
  readonly overlay: HTMLElement;
  readonly model: ViewModel | undefined;
  readonly scene: GeometryScene | undefined;
  readonly selection: SelectionModel;
  readonly viewport: ViewportState;
  readonly size: () => { width: number; height: number };
  readonly setPreview: (preview: ToolPreview | null) => void;
  /** The active tool preview, for the resize handle. */
  readonly preview: () => ToolPreview | null;
  readonly interactionPainters: Pick<InteractionPainters, "add" | "invalidate">;
  /** The view's frame clock; auto-pan requests its frames here. */
  readonly clock: FrameClock;
  /** The entity under the pointer and, on a port, the port too. */
  readonly setHovered: (id: string | undefined, port?: string) => void;
  /** The node's body bounds in client pixels; used by hover events. */
  readonly nodeRect: (id: string) => ViewRect | undefined;
  /** The pickable square of a port in client pixels; used by hover events. */
  readonly portRect: (node: string, port: string) => ViewRect | undefined;
  /** A world rectangle in client pixels; undefined while the view cannot be measured. */
  readonly clientRect: (bounds: Rect<"world">) => ViewRect | undefined;
  /** Attach an element to the DOM overlay (the group title editor lives there). */
  readonly attachOverlay: OverlayHost["attach"];
  /** The group whose title the built-in field edits changed (undefined: none). */
  readonly setEditingTitle: (group: string | undefined) => void;
  readonly theme: () => ThemeTokens;
  /** `false` keeps selection and commands but attaches no DOM listeners. */
  readonly input: false | InputOptions;
  readonly interactionOptions: InteractionOptionsInput | undefined;
  readonly routeEditors: Pick<RouteEditorRegistry, "get">;
  /** Routers per connection kind; route editors re-route through them. */
  readonly routers: Pick<RouterRegistry, "get">;
  /** Which small press targets the view shows at a zoom, from the current theme. */
  readonly visibleTargets: (zoom: number) => VisibleTargets;
  readonly portRadius: () => number;
  /** The view's zoom range, read on every use because it can change at runtime. */
  readonly zoomLimits: ResolvedZoomLimits;
  /** Start locked. */
  readonly locked: boolean;
  /** Connection validator verdicts; defaults to the model's own `verdicts`. */
  readonly verdicts?: VerdictService;
}

export interface Editing {
  readonly commands: CommandRegistry;
  readonly clipboard: ViewClipboard;
  readonly on: ViewContextMenu["on"];
  /** Raise a view event for the mount code that owns its source (viewport, selection). */
  readonly emit: ViewEvents<ViewEventMap>["emit"];
  /** Whether any handler listens for the event type. */
  listens(type: keyof ViewEventMap): boolean;
  /** The view lock: editing gestures and commands are refused while it is on. */
  locked(): boolean;
  setLocked(locked: boolean): void;
  /** The hovered entity, or null. Always null without editing input. */
  hover(): HoverTarget | null;
  /**
   * Recompute the hover, the cursor and the grab cue from the last pointer position (the
   * view moved under it).
   */
  refreshHover(): void;
  /** Replace or remove the connection chooser; cancels a pending choice. */
  readonly setConnectionChooser: ViewConnectionChoice["setChooser"];
  interactionOptions(): InteractionOptions;
  setInteractionOptions(
    patch: InteractionOptionsInput,
    opts?: { readonly replace?: boolean },
  ): void;
  /** Fit all content once with the given padding and cap. */
  fitAll(opts: FitOptions): ViewCommandOutcome;
  /** Ease the viewport to a target (jumps with reduced motion). */
  easeTo(target: Viewport): void;
  /** True while something on the interaction layer is drawn in world space. */
  interactionFollowsViewport(): boolean;
  dispose(): void;
}

const NO_MODEL: Rejection = rejectionOf(
  "unknown-entity",
  "The view has no model",
);
const noModel = (): ViewCommandOutcome => err(NO_MODEL);
/** Fit and reveal need a model; zooming does not, so it is added where the view is built. */
const UNBOUND_VIEW: Omit<ViewCommands, keyof ZoomCommands> = {
  fitAll: noModel,
  fitSelection: noModel,
  resetView: noModel,
  reveal: noModel,
};

/** The ID painters see as hovered: a port counts as its node. */
function hoverId(target: HoverTarget | null): string | undefined {
  if (!target) return undefined;
  if (target.kind === "connection") return target.connection;
  return target.kind === "group" ? target.group : target.node;
}

export function attachEditing(deps: EditingDeps): Editing {
  const { model, scene, selection, viewport } = deps;
  const lock = createViewLock(deps.locked);
  const events = createViewEvents<ViewEventMap>();
  // Pointer gestures commit through `commit` below; everything else is a view command.
  let gesturing = false;
  const editable: EditableModel | undefined =
    model && isEditable(model)
      ? observeConnectionRejections(model, (rejection) =>
          events.emit("connection-rejected", {
            rejection,
            source: gesturing ? "gesture" : "command",
          }),
        )
      : undefined;
  const reader: GraphReader | undefined = model?.reader;
  // Smooth zoom and fit ease the viewport on the view's own frame clock; with reduced
  // motion the person asked for, they jump.
  const animator = createViewportAnimator({
    viewport: { get: viewport.get, set: viewport.set },
    size: deps.size,
    clock: deps.clock,
    reducedMotion: () =>
      deps.root.ownerDocument.defaultView?.matchMedia?.(
        "(prefers-reduced-motion: reduce)",
      ).matches === true,
  });
  // Fit stays inside the view's zoom limits.
  const zoomLimits = (): { min: number; max: number } => ({
    min: deps.zoomLimits.min,
    max: deps.zoomLimits.max,
  });
  const fitWith = (opts: FitOptions): ViewCommands =>
    reader && scene
      ? createViewCommands({
          reader,
          scene,
          selection,
          viewport: { get: viewport.get, set: viewport.set },
          size: deps.size,
          zoomLimits,
          animator,
          options: {
            ...opts,
            // The caller's bounds, kept within the view's zoom limits.
            minZoom: Math.max(
              opts.minZoom ?? deps.zoomLimits.min,
              deps.zoomLimits.min,
            ),
            maxZoom: Math.min(
              opts.maxZoom ?? DEFAULT_FIT_MAX_ZOOM,
              deps.zoomLimits.max,
            ),
          },
        })
      : {
          ...UNBOUND_VIEW,
          ...createZoomCommands({
            viewport: { get: viewport.get, set: viewport.set },
            size: deps.size,
            limits: zoomLimits,
            animator,
          }),
        };
  // The fit commands carry the zoom range they were built with: rebuilt when it changes.
  let fitCommands = { min: NaN, max: NaN, commands: fitWith({}) };
  const currentView = (): ViewCommands => {
    const { min, max } = deps.zoomLimits;
    if (fitCommands.min !== min || fitCommands.max !== max) {
      fitCommands = { min, max, commands: fitWith({}) };
    }
    return fitCommands.commands;
  };
  // Group title editing: the built-in field, or an event for an app editor.
  let interactionOptions: InteractionOptionsInput =
    deps.interactionOptions ?? {};
  // Resolve once now, so misused options throw at mount rather than in a gesture.
  resolveInteractionOptions(interactionOptions);
  const titleEditor: GroupTitleEditor | undefined =
    editable && reader && scene && deps.input !== false
      ? createGroupTitleEditor({
          document: deps.root.ownerDocument,
          attach: deps.attachOverlay,
          reader,
          scene,
          theme: deps.theme,
          rename: (group, title) =>
            void editable.execute({ kind: "renameGroup", group, title }),
          focusView: () => deps.root.focus({ preventScroll: true }),
          editingChanged: deps.setEditingTitle,
        })
      : undefined;
  const editGroupTitle = (group: GroupId): boolean => {
    const entry = scene?.group(group);
    const options = resolveInteractionOptions(interactionOptions).groups;
    if (!entry || !titleEditor || lock.get() || options === false) return false;
    if (options.titleEditor) return titleEditor.open(group);
    if (events.count("group-title-edit") === 0) return false;
    const rect = deps.clientRect(entry.titleStrip);
    events.emit("group-title-edit", {
      group,
      title: entry.record.title,
      ...(rect ? { rect } : {}),
    });
    return true;
  };
  const commands = createCommandRegistry(
    () => {
      const pointer = input?.pointerWorld();
      return {
        model: editable,
        reader,
        selection,
        view: currentView(),
        ...(titleEditor ? { editGroupTitle } : {}),
        ...(pointer ? { pointer } : {}),
      };
    },
    lock.get,
    () => events.emit("availability", { cause: "commands" }),
  );
  const offs: Array<() => void> = [];
  const menu = createViewContextMenu(deps.root, events);
  let hover: HoverTracker | undefined;
  let input: DomInput | undefined;
  let verdictDriver: VerdictDriver | undefined;
  let choices: ViewConnectionChoice | undefined;
  let bridge: ClipboardEvents | undefined;
  let handles: ReturnType<typeof createResizeHandles> | undefined;
  let grips: ReturnType<typeof createWireGrabWiring> | undefined;
  const clipOptions = deps.input === false ? undefined : deps.input?.clipboard;
  const clipboard: ClipboardService | undefined = reader
    ? createClipboardService({
        reader,
        model: editable,
        selection,
        locked: lock.get,
        bufferChanged: () =>
          events.emit("availability", { cause: "clipboard" }),
        pointer: () => input?.pointerWorld(),
        system:
          clipOptions?.system === false
            ? undefined
            : systemClipboardOf(deps.root),
        ...(clipOptions ? { options: clipOptions } : {}),
        ...fragmentOptionsOf(model),
      })
    : undefined;
  registerBuiltinCommands(commands, clipboard);
  // `interactionOptions` is one object per change, so the tool context re-resolves only after
  // `setInteractionOptions`.
  if (deps.input !== false && model && reader && scene) {
    const options = deps.input ?? {};
    const platform =
      options.platform ??
      detectPlatform(deps.root.ownerDocument.defaultView?.navigator);
    const keymap = createKeymap(platform, options.keymap ?? DEFAULT_KEYMAP);
    const router = createToolRouter(options.tools ?? defaultToolSlots());
    const verdicts =
      deps.verdicts ?? (model as { verdicts?: VerdictService }).verdicts;
    const sizeLimits = sizeLimitsOf(model);
    const probe = editable
      ? capabilityProbe({
          reader,
          can: (command) => editable.can(command),
          ...(sizeLimits ? { sizeLimits } : {}),
        })
      : () => ({ available: false, rejection: NO_MODEL });
    // While locked no editing action is available and no edit can be planned, so no tool
    // starts or finishes one; locking also ends gestures and cancels a pending choice, so
    // nothing planned earlier arrives late.
    const can: typeof probe = (action, id) =>
      lock.get() ? LOCKED : probe(action, id);
    const commit = (command: Command): void => {
      gesturing = true;
      try {
        editable?.execute(command);
      } finally {
        gesturing = false;
      }
    };
    const context = createToolContext({
      reader,
      scene,
      selection,
      viewport: viewport.get,
      can,
      ...(sizeLimits ? { sizeLimits } : {}),
      ...(editable
        ? {
            plan: (command: Command): PlanResult =>
              lock.get()
                ? { kind: "rejected", rejection: VIEW_LOCKED }
                : editable.plan(command),
          }
        : {}),
      options: () => interactionOptions,
      visibleTargets: deps.visibleTargets,
      portRadius: deps.portRadius,
      zoomRange: deps.zoomLimits,
      chooserInstalled: () => choices?.installed() === true,
      verdictsInstalled: () => verdicts !== undefined,
      routeEditors: {
        get: (kind) => (lock.get() ? undefined : deps.routeEditors.get(kind)),
      },
      reroute: (entry, route) =>
        rerouteEntry(entry, route, { reader, scene, routers: deps.routers }),
    });
    if (verdicts && editable) {
      verdictDriver = createVerdictDriver({
        verdicts,
        plan: (command) => editable.plan(command),
        gestureActive: () =>
          VERDICT_TOOLS.has(router.activeTool) || choices?.pending() === true,
        // A verdict changes no model revision, so cached evaluations are dropped by hand.
        settled() {
          context.invalidate();
          input?.verdictSettled();
          choices?.verdictSettled();
        },
      });
    }
    handles = editable
      ? createResizeHandles({
          model,
          scene,
          selection,
          can,
          zoom: () => viewport.get().zoom,
          preview: deps.preview,
          interactionPainters: deps.interactionPainters,
        })
      : undefined;
    grips = editable
      ? createWireGrabWiring({
          model,
          context,
          preview: deps.preview,
          interactionPainters: deps.interactionPainters,
        })
      : undefined;
    const live = handles;
    const liveGrips = grips;
    input = attachDomInput(deps.root, {
      router,
      context,
      overlay: deps.overlay,
      platform,
      host: {
        preview: deps.setPreview,
        commit,
        choose: (release) => choices?.open(release),
        requestVerdict: (source, target, command) =>
          verdictDriver?.request(source, target, command),
        requestVerdicts: (pairs) => verdictDriver?.requestPairs(pairs),
        rejected: (rejection) =>
          events.emit("connection-rejected", { rejection, source: "gesture" }),
        editGroupTitle: (group) => void editGroupTitle(group),
        selection,
        viewport(op) {
          if (op.kind === "panBy") viewport.panBy(op.dx, op.dy);
          else if (op.kind === "zoomAt") viewport.zoomAt(op.anchor, op.factor);
          else viewport.set(op.viewport);
        },
      },
      coords(clientX, clientY) {
        const v = viewport.clientToViewport(clientX, clientY);
        const w = viewport.clientToWorld(clientX, clientY);
        return v.ok && w.ok ? { viewport: v.value, world: w.value } : undefined;
      },
      onKey(event) {
        const resolved = keymap.resolve(
          event,
          interactionOptions.gridStep ?? 1,
        );
        if (!resolved) return false;
        // A held key whose binding acts once: the repeat is consumed and runs nothing.
        if (event.repeat && !resolved.repeat) return true;
        // Clipboard chords: the browser's copy/cut/paste event runs the command.
        if (resolved.native && bridge) return "native";
        commands.run(resolved.command, resolved.args);
        return true;
      },
      hover: {
        move: (x, y) => hover?.move(x, y),
        leave: () => {
          hover?.leave();
          liveGrips?.clear();
        },
        gestureEnded: () => {
          hover?.gestureEnded();
          // A gesture that changes nothing (a drop back on the same port, Escape, a
          // refusal) leaves the cue of the press behind; the next pointer move makes a new one.
          liveGrips?.clear();
        },
      },
      hoverCursor: (world) => {
        liveGrips?.track(world);
        return live?.cursorAt(world) ?? routeCursorAt(world, context());
      },
      clock: deps.clock,
      autoPan: { clock: deps.clock, size: deps.size },
      // A pending choice still wants its requests; it ends them itself when it is over.
      onGestureEnd: () => {
        if (choices?.pending() !== true) verdictDriver?.gestureEnded();
      },
      onGestureCancelled: (cancellation) =>
        events.emit("gesture-cancelled", cancellation),
    });
    if (clipboard) {
      bridge = attachClipboardEvents(deps.root, {
        run: commands.run,
        overlay: deps.overlay,
        bound: (id) => keymap.bindings.some((b) => b.command === id),
      });
    }
    hover = createHoverTracker({
      pickAt(clientX, clientY) {
        const world = viewport.clientToWorld(clientX, clientY);
        return world.ok ? context().pick(world.value) : [];
      },
      nodeRect: deps.nodeRect,
      portRect: deps.portRect,
      gesture: () => router.activePointer !== undefined,
      clock: deps.clock,
      emit(event) {
        deps.setHovered(
          hoverId(event.target),
          event.target?.kind === "port" ? event.target.port : undefined,
        );
        events.emit("hover", event);
      },
    });
    const dom = input;
    choices = attachViewConnectionChoice(deps.root, {
      model,
      overlay: deps.overlay,
      viewport,
      commit,
      clearPreview: () => deps.setPreview(null),
      chooser: options.chooseConnection,
      cancelled: (cancellation) =>
        events.emit("gesture-cancelled", cancellation),
      ...(verdictDriver && editable
        ? {
            verification: choiceVerification({
              driver: verdictDriver,
              plan: (command) => editable.plan(command),
              context,
              setPreview: deps.setPreview,
            }),
          }
        : {}),
    });
    menu.attach({
      overlay: deps.overlay,
      platform,
      context,
      selection,
      size: deps.size,
      activePointer: () => router.activePointer,
      cancelGesture: dom.cancelGesture,
    });
    offs.push(
      model.on("change", (e) => {
        dom.modelChanged(gestureChangeOf(e));
        hover?.entitiesRemoved(removedIds(e.patch.ops));
        titleEditor?.groupsChanged(e.changed.groups);
      }),
      model.on("reset", () => {
        titleEditor?.cancel();
        dom.modelReset();
        hover?.modelReset();
      }),
    );
  }

  return {
    commands,
    clipboard: clipboard ?? UNBOUND_CLIPBOARD,
    on: menu.on,
    emit: events.emit,
    listens: (type) => events.count(type) > 0,
    locked: lock.get,
    setLocked(next) {
      if (!lock.set(next)) return;
      if (next) {
        // An open gesture ends with the lock: nothing it was about to do may commit.
        // Unlocking cancels nothing, so a pan or marquee in progress carries on.
        if (input?.cancelGesture("locked")) {
          events.emit("gesture-cancelled", { reason: "locked", ids: [] });
        }
        choices?.cancel();
        titleEditor?.cancel();
        deps.setPreview(null);
      }
      events.emit("lock", { locked: next });
    },
    hover: () => hover?.current() ?? null,
    refreshHover() {
      hover?.refresh();
      input?.viewMoved();
    },
    setConnectionChooser: (chooser) => choices?.setChooser(chooser),
    interactionOptions: () => resolveInteractionOptions(interactionOptions),
    setInteractionOptions(patch, opts) {
      const next = opts?.replace
        ? { ...patch }
        : { ...interactionOptions, ...patch };
      resolveInteractionOptions(next); // throws for misuse before anything changes
      interactionOptions = next;
      grips?.optionsChanged();
    },
    fitAll: (opts) => fitWith(opts).fitAll(),
    easeTo: (target) => animator.animateTo(target),
    interactionFollowsViewport: () =>
      handles?.visible() === true || grips?.visible() === true,
    dispose() {
      animator.dispose();
      for (const off of offs.splice(0)) off();
      menu.dispose();
      titleEditor?.dispose();
      hover?.dispose();
      hover = undefined;
      events.clear();
      choices?.dispose();
      bridge?.dispose();
      bridge = undefined;
      input?.dispose();
      input = undefined;
      verdictDriver?.dispose();
      verdictDriver = undefined;
      handles?.dispose();
      handles = undefined;
      grips?.dispose();
      grips = undefined;
      clipboard?.dispose();
    },
  };
}
