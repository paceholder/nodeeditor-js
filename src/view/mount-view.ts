/**
 * `mountView`: the only place the view touches the browser.
 *
 * Creates the layer stack, tracks container metrics, owns the frame scheduler, binds the
 * model (own geometry scene, committed changes mark layers dirty), and returns a handle
 * whose `dispose()` releases every observer, listener, frame request, subscription
 * and DOM node.
 */
import {
  type ConnectionId,
  createGeometryRegistry,
  createRouterRegistry,
  DEFAULT_VIEWPORT,
  type Endpoint,
  nodeId,
  portId,
  rect,
  rejectionOf,
  viewportToWorld,
  worldToViewport,
} from "../core/index.js";
import { isEditable } from "./interact/commands/editable-model.js";
import { createDropTarget } from "./interact/drop-target/drop-target.js";
import { createOverlayHost } from "./interact/overlay/overlay-host.js";
import { createPresence } from "./interact/overlay/presence.js";
import { createSelectionModel } from "./interact/selection/selection-model.js";
import { createViewSelection } from "./interact/selection/view-selection.js";
import { activeGridStep } from "./interact/snapping/snap-mode.js";
import { backingSize } from "./platform/dom/backing-size.js";
import {
  type ContainerMetrics,
  observeContainer,
} from "./platform/dom/container-metrics.js";
import {
  createLayerStack,
  DEFAULT_VIEW_LABEL,
} from "./platform/dom/layer-stack.js";
import {
  createFrameScheduler,
  type FrameClock,
  type LayerName,
} from "./platform/frame-scheduler.js";
import { bindModel, type ModelBinding } from "./platform/model-binding.js";
import { mergePendingState, pendingStateOf } from "./platform/pending-state.js";
import { createStatsRecorder } from "./platform/render-stats.js";
import { rethrowLater } from "./platform/rethrow-later.js";
import { clientRectOf, type ViewRect, viewRect } from "./platform/view-rect.js";
import { createViewportNotifier } from "./platform/viewport-notify.js";
import { createViewportState } from "./platform/viewport-state.js";
import { createZoomLimits } from "./platform/zoom-limits.js";
import { createAssetService } from "./render/assets/asset-service.js";
import { createDecorationCache } from "./render/decorations/decoration-cache.js";
import { defaultDecorations } from "./render/decorations/decoration-presets.js";
import { createInteractionPainters } from "./render/paint/interaction-painters.js";
import { createLayerPainter } from "./render/paint/layer-painter.js";
import { detailLevel, visibleTargets } from "./render/paint/level-of-detail.js";
import {
  createIdSet,
  createPreviewHost,
} from "./render/paint/previews/preview-host.js";
import {
  DEFAULT_Z_ORDER,
  EMPTY_ITEM_STATE,
  type ItemState,
} from "./render/paint/scene-layer.js";
import { createPainterRegistries } from "./render/registries/painters.js";
import { createRouteEditorRegistry } from "./render/registries/route-editor-registry.js";
import { createThemeController } from "./render/theme/theme-controller.js";
import { attachEditing, type Editing } from "./view-editing.js";
import { exportImage } from "./view-export.js";
import { createMinimap } from "./view-minimap.js";
import type { ViewHandle, ViewOptions } from "./view-types.js";

export type { InputOptions, ViewHandle, ViewOptions } from "./view-types.js";

export function mountView(
  container: HTMLElement,
  options: ViewOptions = {},
): ViewHandle {
  const win = container.ownerDocument.defaultView;
  if (!win) throw new Error("mountView needs an attached document");
  // A view on another view's scene takes the registrations that scene was built from, so
  // the two can never disagree; asking for registrations of its own is a misuse. Checked
  // first, so a refused mount has built nothing.
  const sharing = options.shareSceneWith?.sceneShare;
  if (options.shareSceneWith) {
    if (!sharing) {
      throw new Error("shareSceneWith needs a view that has a model");
    }
    if (options.geometry || options.routers || options.zOrder) {
      throw new Error(
        "a view that shares a scene takes its geometry, routers and zOrder from it",
      );
    }
    if (options.model !== sharing.model) {
      throw new Error("shareSceneWith needs a view of the same model");
    }
    if (!sharing.alive) {
      throw new Error("the view to share a scene with is disposed");
    }
  }
  const zoomLimits = createZoomLimits(options.zoomLimits);
  const stack = createLayerStack(container, options.label);
  let disposed = false;
  let backing = { width: 0, height: 0, dpr: 0 };

  const clock: FrameClock = options.frameClock ?? {
    request: (cb) => win.requestAnimationFrame(cb),
    cancel: (h) => win.cancelAnimationFrame(h),
  };

  const painters = options.painters ?? createPainterRegistries();
  const geometry =
    sharing?.geometry ?? options.geometry ?? createGeometryRegistry();
  const routers = sharing?.routers ?? options.routers ?? createRouterRegistry();
  const zOrder = sharing?.zOrder ?? options.zOrder ?? DEFAULT_Z_ORDER;
  const routeEditors = options.routeEditors ?? createRouteEditorRegistry();
  const assets = createAssetService(options.assets);
  // An image export loads pictures with the same resolver into a service of its own (D4).
  let resolver = options.assets?.resolve;
  // Aborted on dispose: an export in progress ends and frees what it holds.
  const exports = new AbortController();
  const stats = createStatsRecorder();
  // The theme is three layers: the built-in default, the page's CSS custom properties, and
  // the app's code, which wins (theme-controller.ts). `markDirty` and `editing` are defined
  // below; the controller calls back only after the view is built.
  const themeCtl = createThemeController({
    root: stack.root,
    initial: options.theme,
    cssTheme: options.cssTheme !== false,
    changed: (next) => {
      markDirty("background", "scene", "interaction");
      minimap.themeChanged();
      repaintMinimap();
      editing.emit("theme", next);
    },
    repaint: () => {
      markDirty("background", "scene", "interaction");
      minimap.themeChanged();
      repaintMinimap();
    },
  });
  const markDirty = (...layers: readonly LayerName[]): void =>
    scheduler.markDirty(...layers);
  /** The minimap follows the viewport, the size, the theme and the model; nothing else. */
  const repaintMinimap = (): void => {
    if (minimap.active) scheduler.markDirty("minimap");
  };
  const viewportNotifier = createViewportNotifier(
    () => viewport.get(),
    options.initialViewport ?? DEFAULT_VIEWPORT,
  );
  const interactionPainters = createInteractionPainters(() =>
    markDirty("interaction"),
  );

  const binding: ModelBinding | undefined = options.model
    ? bindModel(options.model, {
        geometry,
        routers,
        zOrder,
        // Selected nodes stay on top, so a node just moved onto others can still be used.
        raised: (id) => itemState.isSelected(id),
        markDirty: (...layers) => markDirty(...layers),
        changed: repaintMinimap,
        ...(sharing ? { share: sharing } : {}),
      })
    : undefined;
  const reader = options.model?.reader;
  const scene = binding?.scene;
  const model = options.model;
  const decorations =
    model && reader
      ? createDecorationCache({
          reader,
          policy: options.decorations ?? defaultDecorations,
          ...(model.directionOf
            ? { directionOf: (id: ConnectionId) => model.directionOf?.(id) }
            : {}),
          ...(model.directionOfProposal
            ? {
                directionOfProposal: (
                  ends: readonly [Endpoint, Endpoint],
                  kind: string,
                ) => model.directionOfProposal?.(ends, kind),
              }
            : {}),
        })
      : undefined;

  const presence = createPresence(() => scene);
  const overlay = createOverlayHost({
    layer: stack.overlay,
    viewport: () => viewport.get(),
    scene: () => scene,
    detail: () => detailLevel(viewport.get().zoom, themeCtl.current()),
    // A node dragged by a move preview is drawn at the offset; the scene still has it at rest.
    nodeOffset: (node) => {
      const shown = previews.current();
      return shown?.kind === "move" && shown.moving.includes(node)
        ? shown.offset
        : undefined;
    },
  });

  // Entities a drag preview draws itself are hidden from the scene layer (D6).
  const hidden = createIdSet();
  // Selected nodes the current drag leaves in place; they get a padlock.
  const blocked = createIdSet();
  const baseState = options.itemState ?? EMPTY_ITEM_STATE;
  // The view's own selection and hover feed the painters next to any app-supplied state.
  const selection = createSelectionModel();
  const offSelection = [
    ...(options.model ? [selection.bindToModel(options.model)] : []),
    selection.on(() => markDirty("scene")),
  ];

  let hovered: string | undefined;
  // The group whose title the built-in field edits: its painted title steps aside.
  let editingTitle: string | undefined;
  // The port under the pointer; its node is `hovered`.
  let hoveredPort: string | undefined;
  // What an external authority has not confirmed, when the model reports it.
  const itemState: ItemState = {
    isSelected: (id) => selection.isSelected(id) || baseState.isSelected(id),
    isHovered: (id) =>
      id === hovered || id === hoveredPort || baseState.isHovered(id),
    isHidden: (id) => hidden.has(id) || baseState.isHidden?.(id) === true,
    isBlocked: (id) => blocked.has(id) || baseState.isBlocked?.(id) === true,
    isEditing: (id) =>
      id === editingTitle || baseState.isEditing?.(id) === true,
    ...mergePendingState(pendingStateOf(options.model), baseState),
  };

  const paintLayer = createLayerPainter({
    canvases: stack.canvases,
    backing: () => backing,
    viewport: () => viewport.get(),
    theme: themeCtl.current,
    painters,
    interactionPainters,
    assets,
    zOrder,
    itemState,
    routeEditors,
    bound: () => (reader && scene ? { reader, scene } : undefined),
    minimap: () => minimap.picture(),
    onError: (layer, error) => reportPaintError(layer, error),
    ...(decorations ? { decorations } : {}),
  });
  // Painter errors go to `"paint-error"` listeners, else are rethrown outside the frame.
  const reportPaintError = (layer: LayerName, error: unknown): void => {
    if (editing.listens("paint-error"))
      editing.emit("paint-error", { layer, error });
    else rethrowLater(error);
  };

  const scheduler = createFrameScheduler(
    clock,
    (layer) => {
      // Zero-size containers wait for measurable bounds.
      if (!metrics.isMeasurable()) return;
      const t0 = win.performance.now();
      const painted = paintLayer(layer);
      stats.layerPainted(layer, win.performance.now() - t0);
      if (painted && reader) {
        stats.scenePainted(painted, {
          nodes: reader.nodes().length,
          connections: reader.connections().length,
        });
      }
    },
    () => {
      stats.frameEnd();
      // What this frame drew stops being pinned in the asset cache.
      assets.endFrame();
      if (overlay.count > 0) overlay.layout();
      viewportNotifier.flush();
    },
    (error, layer) =>
      layer ? reportPaintError(layer, error) : rethrowLater(error),
  );
  interactionPainters.add(presence.painter);
  const previews = createPreviewHost({
    interactionPainters,
    hidden,
    blocked,
    invalidateScene: () => markDirty("scene"),
    reducedMotion: () =>
      win.matchMedia("(prefers-reduced-motion: reduce)").matches,
    bound: () =>
      reader && scene
        ? {
            reader,
            scene,
            routers,
            painters,
            zOrder,
            state: itemState,
            assets,
            routeEditors,
            ...(decorations ? { decorations } : {}),
          }
        : undefined,
  });
  const dirtyAll = (): void => {
    markDirty("background", "scene", "interaction");
    repaintMinimap();
  };

  // An initial fit that found the model empty, waiting for the first nodes. A pan or a
  // zoom before they arrive cancels it.
  let contentFit: typeof options.initialFit;
  let themeReadAtSize = false;
  // Runs on the first measurable layout, once, unless the app chose the viewport.
  let pendingInitialFit = options.initialViewport
    ? undefined
    : options.initialFit;
  const metrics: ContainerMetrics = observeContainer(stack.root, () => {
    if (!metrics.isMeasurable()) return;
    const { width, height } = metrics.size();
    // Exact device-pixel box where reported, capped in area; `dpr` is what painting uses.
    const store = backingSize(
      { width, height },
      metrics.dpr(),
      metrics.devicePixelSize(),
    );
    const dpr = store.dpr;
    if (
      backing.width !== width ||
      backing.height !== height ||
      backing.dpr !== dpr ||
      stack.canvases.scene.width !== store.pixelWidth ||
      stack.canvases.scene.height !== store.pixelHeight
    ) {
      backing = { width, height, dpr };
      stack.resize(store.pixelWidth, store.pixelHeight);
    }
    // A detached or unsized element has no custom properties to read yet.
    if (!themeReadAtSize) {
      themeReadAtSize = true;
      themeCtl.refresh();
    }
    if (pendingInitialFit) {
      const fit = pendingInitialFit;
      pendingInitialFit = undefined;
      // An empty model has nothing to fit: wait for the first content, once.
      if (reader && reader.nodes().length === 0) contentFit = fit;
      else editing.fitAll(fit === true ? {} : fit);
    }
    dirtyAll();
    // Resizing cleared the canvases. Resize observers run after layout and before the
    // browser paints, so painting now means the cleared state is never shown.
    scheduler.flush(win.performance.now());
  });
  const viewport = createViewportState(
    metrics,
    () => {
      contentFit = undefined;
      viewportNotifier.markChanged();
      scheduler.markDirty("background", "scene");
      minimap.follow();
      // Presence, the resize handle and the grab cue are in world space: they follow the viewport.
      if (presence.active || editing.interactionFollowsViewport())
        scheduler.markDirty("interaction");
    },
    options.initialViewport ?? DEFAULT_VIEWPORT,
    zoomLimits,
  );

  const minimap = createMinimap({
    options: options.minimap,
    parent: stack.root,
    canvas: stack.canvases.minimap,
    viewport: () => viewport.get(),
    setViewport: (next) => void viewport.set(next),
    ease: (target) => editing.easeTo(target),
    bounds: () => scene?.contentBounds(),
    size: () => (metrics.isMeasurable() ? metrics.size() : undefined),
    dpr: () => backing.dpr,
    theme: themeCtl.current,
    repaint: () => scheduler.markDirty("minimap"),
  });

  /** Whether the node with this ID is painted by a painter that draws hover. */
  const paintsHover = (id: string | undefined): boolean => {
    const node = id === undefined ? undefined : reader?.getNode(nodeId(id));
    return (
      node !== undefined &&
      painters.nodes.get(node.type).repaintOnHover === true
    );
  };

  const handleNodeRect = (id: string): ViewRect | undefined => {
    const body = scene?.node(nodeId(id))?.bodyBounds;
    if (!body || !metrics.isMeasurable()) return undefined;
    return clientRectOf(body, viewport.get(), metrics.clientRect());
  };

  // The bounding square of a port's capture circle: the radius is in CSS pixels, so the square
  // keeps its size at every zoom.
  const handlePortRect = (node: string, port: string): ViewRect | undefined => {
    const anchor = scene
      ?.node(nodeId(node))
      ?.anchors.find((a) => a.portId === portId(port));
    if (!anchor || !metrics.isMeasurable()) return undefined;
    const at = worldToViewport(viewport.get(), anchor.position);
    const origin = metrics.clientRect();
    const r = anchor.captureRadiusPx;
    return viewRect(
      origin.left + at.x - r,
      origin.top + at.y - r,
      2 * r,
      2 * r,
    );
  };

  const editing: Editing = attachEditing({
    root: stack.root,
    overlay: stack.overlay,
    model: options.model,
    scene,
    selection,
    viewport,
    size: () => metrics.size(),
    setPreview: previews.set,
    preview: previews.current,
    interactionPainters,
    clock,
    nodeRect: (id) => handleNodeRect(id),
    portRect: handlePortRect,
    clientRect: (bounds) =>
      metrics.isMeasurable()
        ? clientRectOf(bounds, viewport.get(), metrics.clientRect())
        : undefined,
    attachOverlay: overlay.attach,
    setEditingTitle(group) {
      if (group === editingTitle) return;
      editingTitle = group;
      markDirty("scene");
    },
    theme: themeCtl.current,
    setHovered(id, port) {
      if (id === hovered && port === hoveredPort) return;
      const left = hovered;
      const portChanged = port !== hoveredPort;
      hovered = id;
      hoveredPort = port;
      // A hovered port grows; otherwise only a painter that draws hover needs the scene.
      if (portChanged || paintsHover(left) || paintsHover(id))
        markDirty("scene");
    },
    input: options.input ?? {},
    interactionOptions: options.interaction,
    routeEditors,
    routers,
    visibleTargets: (zoom) => visibleTargets(zoom, themeCtl.current()),
    portRadius: () => themeCtl.current().portRadius,
    zoomLimits,
    locked: options.locked === true,
    ...(options.verdicts ? { verdicts: options.verdicts } : {}),
  });

  // The view moved under a resting pointer: the entity beneath it may have changed.
  // Apps subscribe through the view's one event channel.
  const viewSelection = createViewSelection(selection);
  offSelection.push(
    selection.on(() => editing.emit("selection", viewSelection.state())),
  );
  const offViewportHover = [
    viewportNotifier.on(() => editing.refreshHover()),
    viewportNotifier.on((v) => editing.emit("viewport", v)),
  ];

  const dropTarget = createDropTarget({
    interactionPainters,
    assetsFor: (ctx, scale) => assets.drawer(ctx, scale),
    worldAt(clientX, clientY) {
      if (!metrics.isMeasurable()) return undefined;
      const r = metrics.clientRect();
      const { width, height } = metrics.size();
      const inside =
        clientX >= r.left &&
        clientX <= r.left + width &&
        clientY >= r.top &&
        clientY <= r.top + height;
      const at = inside ? viewport.clientToWorld(clientX, clientY) : undefined;
      return at?.ok ? at.value : undefined;
    },
    gridStep: () => activeGridStep(editing.interactionOptions()),
    locked: () => editing.locked(),
    creationRejection(nodeType, position) {
      const model = options.model;
      if (!model || !isEditable(model)) {
        return rejectionOf("capability-denied", "The model cannot be edited");
      }
      if (nodeType === undefined) return undefined;
      const answer = model.can({
        kind: "createNode",
        type: nodeType,
        position,
      });
      return answer.available ? undefined : answer.rejection;
    },
    emit: (event) => editing.emit("drop", event),
  });
  // A lock ends a drag in progress.
  const offDropLock = editing.on("lock", ({ locked }) => {
    if (locked) dropTarget.end();
  });

  // The first nodes of a model that was empty at the initial fit: fit them once.
  const fitFirstContent = (): void => {
    const fit = contentFit;
    if (!fit || !reader || reader.nodes().length === 0) return;
    if (!metrics.isMeasurable()) return;
    contentFit = undefined;
    editing.fitAll(fit === true ? {} : fit);
  };
  const offContentFit = options.model
    ? [
        options.model.on("change", fitFirstContent),
        options.model.on("reset", fitFirstContent),
      ]
    : [];

  const offPainters = [
    painters.nodes.onChange(() => markDirty("scene")),
    painters.portGlyphs.onChange(() => markDirty("scene")),
    painters.connections.onChange(() => markDirty("scene")),
    painters.background.onChange(() => markDirty("background")),
    painters.group.onChange(() => markDirty("scene")),
    routeEditors.onChange(() => markDirty("scene")),
    // A ready or failed asset repaints the scene.
    assets.onChange(() => {
      markDirty("scene");
      if (dropTarget.active()) markDirty("interaction");
    }),
  ];

  return {
    painters,
    geometry,
    routers,
    routeEditors,
    assets: {
      status: assets.status,
      diagnostics: assets.diagnostics,
      retry: assets.retry,
      invalidate: assets.invalidate,
      setResolver(next) {
        resolver = next;
        assets.setResolver(next);
      },
      stats: assets.stats,
    },
    interactionPainters: { add: interactionPainters.add },
    overlay: { attach: overlay.attach },
    setToolPreview: previews.set,
    selection: viewSelection,
    commands: {
      run: editing.commands.run,
      availability: editing.commands.availability,
      list: editing.commands.list,
      register: editing.commands.register,
    },
    clipboard: {
      exportText: editing.clipboard.exportText,
      importText: editing.clipboard.importText,
      pasteFromSystem: editing.clipboard.pasteFromSystem,
      on: editing.clipboard.on,
    },
    on: editing.on,
    dropTarget,
    setConnectionChooser: editing.setConnectionChooser,
    interactionOptions: editing.interactionOptions,
    setInteractionOptions: editing.setInteractionOptions,
    setPresence(entries) {
      presence.set(entries);
      interactionPainters.invalidate();
    },
    exportImage: (opts) =>
      exportImage(
        {
          document: container.ownerDocument,
          signal: exports.signal,
          bound: () => (reader && scene ? { reader, scene } : undefined),
          painters,
          zOrder,
          theme: themeCtl.current,
          decorations,
          selection,
          appHidden: (id) => baseState.isHidden?.(id) === true,
          visibleWorld: () => {
            if (!metrics.isMeasurable()) return undefined;
            const { width, height } = metrics.size();
            const v = viewport.get();
            const at = viewportToWorld(v, { x: 0, y: 0 });
            return rect<"world">(at.x, at.y, width / v.zoom, height / v.zoom);
          },
          nodesWithContent: overlay.nodesWithContent,
          createAssets: () => {
            // The resolver now, which `setResolver` may have replaced or removed.
            const { resolve: _mounted, ...limits } = options.assets ?? {};
            return createAssetService(
              resolver ? { ...limits, resolve: resolver } : limits,
            );
          },
        },
        opts,
      ),
    zoomLimits: () => ({ min: zoomLimits.min, max: zoomLimits.max }),
    setZoomLimits(limits) {
      zoomLimits.set(limits);
      // A zoom now outside the range is pulled back in; `set` clamps and notifies.
      const current = viewport.get();
      if (current.zoom < zoomLimits.min || current.zoom > zoomLimits.max) {
        viewport.set(current);
      }
      // Zoom in and out are unavailable at a limit, whether or not the zoom moved.
      editing.emit("availability", { cause: "zoom-limits" });
    },
    theme: themeCtl.current,
    setTheme: (patch, opts) => themeCtl.setCode(patch, opts?.replace),
    refreshTheme: themeCtl.refresh,
    invalidateDecorations(ids) {
      decorations?.invalidate(ids);
      markDirty("scene");
    },
    setLabel(label) {
      stack.root.setAttribute("aria-label", label ?? DEFAULT_VIEW_LABEL);
    },
    viewport: {
      get: viewport.get,
      set: viewport.set,
      zoomAt: viewport.zoomAt,
      panBy: viewport.panBy,
    },
    clientToWorld: viewport.clientToWorld,
    nodeRect: handleNodeRect,
    portRect: handlePortRect,
    hover: { get: editing.hover },
    get locked() {
      return editing.locked();
    },
    setLocked: editing.setLocked,
    pick(clientX, clientY, opts) {
      const at = viewport.clientToWorld(clientX, clientY);
      if (!at.ok || !scene) return [];
      const zoom = viewport.get().zoom;
      // Hidden targets are not pickable unless the caller asks.
      const shown = visibleTargets(zoom, themeCtl.current());
      return scene.pick(at.value, { ...shown, ...opts, zoom });
    },
    invalidate: (...layers) => markDirty(...layers),
    renderStats: stats.snapshot,
    noteInput: stats.noteInput,
    geometryStats: () => scene?.stats(),
    sceneShare: binding?.share,
    minimap: minimap.handle,
    metrics: () => ({ ...backing }),
    element: stack.root,
    overlayElement: stack.overlay,
    canvases: stack.canvases,
    get disposed() {
      return disposed;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      exports.abort();
      for (const off of offPainters) off();
      for (const off of offContentFit) off();
      offDropLock();
      themeCtl.dispose();
      dropTarget.dispose();
      for (const off of offViewportHover) off();
      // First: a gesture in flight is cancelled while everything it touches still exists.
      editing.dispose();
      for (const off of offSelection) off();
      selection.dispose();
      previews.dispose();
      minimap.dispose();
      binding?.dispose();
      scheduler.dispose();
      viewportNotifier.clear();
      overlay.dispose();
      assets.dispose();
      metrics.dispose();
      stack.destroy();
    },
  };
}
