/** Public option and handle types of `mountView`. */

import type {
  GeometryRegistry,
  HitCandidate,
  NodeId,
  PickOptions,
  Point,
  PortId,
  Rejection,
  Result,
  RouterRegistry,
  SceneItemKind,
  SceneStats,
  VerdictService,
  Viewport,
} from "../core/index.js";
import type { ConnectionChooser } from "./interact/choice/choice-types.js";
import type { ClipboardOptions } from "./interact/clipboard/clipboard-types.js";
import type { ViewClipboard } from "./interact/clipboard/view-clipboard.js";
import type { CommandRegistry } from "./interact/commands/command-registry.js";
import type { KeyBinding, Platform } from "./interact/commands/keymap.js";
import type { FitOptions } from "./interact/commands/view-fit.js";
import type { ViewEventMap } from "./interact/context-menu/context-menu-types.js";
import type { DropTarget } from "./interact/drop-target/drop-types.js";
import type { HoverTarget } from "./interact/hover/hover-types.js";
import type {
  OverlayAnchor,
  OverlayHandle,
} from "./interact/overlay/overlay-host.js";
import type { PresenceEntry } from "./interact/overlay/presence.js";
import type { ViewSelection } from "./interact/selection/view-selection.js";
import type {
  InteractionOptions,
  InteractionOptionsInput,
} from "./interact/tools/interaction-options.js";
import type { ToolSlot } from "./interact/tools/tool-router.js";
import type { ToolPreview } from "./interact/tools/tool-types.js";
import type { FrameClock, LayerName } from "./platform/frame-scheduler.js";
import type { SceneShare, ViewModel } from "./platform/model-binding.js";
import type { RenderStats } from "./platform/render-stats.js";
import type { ViewRect } from "./platform/view-rect.js";
import type { ViewportState } from "./platform/viewport-state.js";
import type { ZoomLimits } from "./platform/zoom-limits.js";
import type { AssetService } from "./render/assets/asset-service.js";
import type { AssetOptions } from "./render/assets/asset-types.js";
import type { DecorationPolicy } from "./render/decorations/decoration-types.js";
import type { ImageExport } from "./render/export/export-run.js";
import type { ImageExportRejection } from "./render/export/export-size.js";
import type { InteractionPainters } from "./render/paint/interaction-painters.js";
import type { ItemState } from "./render/paint/scene-layer.js";
import type { PainterRegistries } from "./render/registries/painters.js";
import type { RouteEditorRegistry } from "./render/registries/route-editor-registry.js";
import type { ThemeInput, ThemeTokens } from "./render/theme/tokens.js";
import type { ImageExportOptions } from "./view-export.js";

/** Pointer, wheel and keyboard input of a mounted view. */
export interface InputOptions {
  /** Tools in router precedence order; the built-in tools when omitted. */
  readonly tools?: readonly ToolSlot[];
  /** Replaces the default keymap. */
  readonly keymap?: readonly KeyBinding[];
  /** `Mod` is Cmd on macOS and Ctrl elsewhere; detected from `navigator` when omitted. */
  readonly platform?: Platform;
  /**
   * Copy, cut, paste and duplicate: the placement step, external-connection
   * handling, and `system: false` to keep the clipboard in-app only.
   */
  readonly clipboard?: ClipboardOptions;
  /**
   * Picks among a policy's alternatives when a connection is released on a target that
   * needs a choice. Without one such a release commits nothing.
   */
  readonly chooseConnection?: ConnectionChooser;
}

/** Where the minimap sits over the view; `none` shows no minimap. */
export type MinimapPlacement =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "none";

/**
 * A small picture of what the view shows, in a corner of the view: the same area, the same
 * shape, every node in the same relative place from corner to corner, drawn at the overview
 * level (plain rectangles and wires, no titles, ports or painters) from the view's own
 * geometry scene. It shows no selection or hover and takes no input.
 */
export interface MinimapOptions {
  /** Default `"bottom-right"`. */
  readonly placement?: MinimapPlacement;
  /** CSS pixels between the minimap and the edge of the view. Default 12. */
  readonly inset?: number;
  /** CSS pixels; the height follows the shape of the view. Default 200. */
  readonly width?: number;
  /**
   * Render settings of the minimap, of the same kind as the view's `theme`: they are laid
   * over the view's own theme, so a colour per node type shows in both.
   */
  readonly theme?: ThemeInput;
}

/** The minimap of a view, always present; it draws nothing while its placement is `none`. */
export interface MinimapHandle {
  placement(): MinimapPlacement;
  /** Move the minimap to a corner, or remove it with `none`; it follows the view again at once. */
  setPlacement(placement: MinimapPlacement): void;
  /** Whether the minimap is drawn: it has a corner and has not been hidden. */
  visible(): boolean;
  /** Hide or show the minimap without losing its placement; a hidden one is not painted. */
  setVisible(visible: boolean): void;
  /**
   * Replace the minimap's options at run time, as if mounted with them: a field left out
   * returns to its default, and `false` is no minimap (placement `none`, defaults otherwise).
   */
  setOptions(options: MinimapOptions | false): void;
}

export interface ViewOptions {
  /**
   * The model to show: reads plus committed-change events (a `GraphModel` fits). The view
   * builds and owns a geometry scene over it and repaints when edits commit. Without a
   * model the scene layer stays empty.
   */
  readonly model?: ViewModel;
  /**
   * Show the model on the geometry scene of another view of the same model, instead of
   * building a second one: one set of node bounds, port positions, wire paths and one
   * spatial index for both. Each view keeps its own viewport, theme, selection and hover.
   * This view takes its `geometry`, `routers` and `zOrder` from that view, so passing any of
   * them as well throws, and `model` must be the same model. The scene is disposed when the
   * last view that uses it is.
   */
  readonly shareSceneWith?: ViewHandle;
  /** Node geometry registrations; a fresh registry is created when omitted. */
  readonly geometry?: GeometryRegistry;
  /**
   * Router per connection kind; a fresh registry (Bezier for every kind) is
   * created when omitted. Its default router also draws the connection-drag preview.
   */
  readonly routers?: RouterRegistry;
  /**
   * Route editor per connection kind; an empty registry is created when
   * omitted, so connections can be selected but their routes cannot be dragged.
   * Register `createOrthogonalSegmentEditor()` next to the orthogonal router.
   */
  readonly routeEditors?: RouteEditorRegistry;
  /** Paint layers bottom to top (also the scene's order). Default connections, nodes, ports. */
  readonly zOrder?: readonly SceneItemKind[];
  /** Painter registries; a fresh set with fallbacks is created when omitted. */
  readonly painters?: PainterRegistries;
  /**
   * Decides the decorations of each node and connection: looks such as a status border or an
   * arrow at a connection's head, drawn after the painters by the painters of
   * `painters.decorations`. Defaults to `defaultDecorations` (a status border on nodes with a
   * status).
   */
  readonly decorations?: DecorationPolicy;
  readonly theme?: ThemeInput;
  /** App asset resolver and cache budget; without a resolver nothing is fetched. */
  readonly assets?: AssetOptions;
  /** Selection/hover/hidden state; the selection model is the intended source. */
  readonly itemState?: ItemState;
  readonly initialViewport?: Viewport;
  /**
   * An opt-in minimap in a corner of the view. Absent or `false`: none, until
   * `view.minimap.setPlacement` asks for one.
   */
  readonly minimap?: MinimapOptions | false;
  /**
   * Zoom range of this view, inside the absolute bounds of the core viewport.
   * Wheel and pinch zoom, `viewport.zoomAt`, `viewport.set` and the fit commands stay
   * inside it; fit never zooms in past `max`.
   */
  readonly zoomLimits?: ZoomLimits;
  /**
   * Where the connection validator's verdicts live. Defaults to the model's own
   * `verdicts`, present when the model was created with a `connectionValidator`; an app
   * with an external adapter passes its own service. Connect gestures ask it about
   * targets whose verdict is unknown and wait for the answer. Views on one model
   * share it.
   */
  readonly verdicts?: VerdictService;
  /**
   * Read the theme from the CSS custom properties `--nodeeditor-*` of the view's element and its
   * ancestors (default `true`; `false` turns the CSS layer off). Read at mount, like the other
   * initial options. The built-in default comes first, then these properties, then the `theme`
   * option and `setTheme`, which win.
   */
  readonly cssTheme?: boolean;
  /**
   * Start with the view locked. While locked, editing gestures and commands are
   * unavailable with a "view locked" reason; pan, zoom, fit, selection, inspection and
   * hover keep working. The lock is view state: it never reaches the model, history or a
   * snapshot, and it does not relax what the model's own permissions refuse.
   */
  readonly locked?: boolean;
  /**
   * The accessible name of the view's root, announced by assistive technology for the
   * editor. Defaults to "Node editor"; pass a localized or more specific name.
   */
  readonly label?: string;
  /**
   * Fit the content once, after the container is first measurable. `true` uses
   * the default padding and cap. Ignored when `initialViewport` is given.
   */
  readonly initialFit?: FitOptions | true;
  /**
   * How the view behaves under the pointer: snapping, connecting, panning, zooming, marquee,
   * groups. Everything left out has its default; `view.setInteractionOptions` changes it later.
   */
  readonly interaction?: InteractionOptionsInput;
  /**
   * Input handling: default tools and keymap when omitted, none with `false`. Editing
   * needs a model with the command API (a `GraphModel` fits); a read-only model still
   * allows selection, pan and zoom.
   */
  readonly input?: false | InputOptions;
  /** Test seam: replaces `requestAnimationFrame`. */
  readonly frameClock?: FrameClock;
}

export interface ViewHandle {
  /** Read and move the viewport. Changes raise `"viewport"`. */
  readonly viewport: Pick<ViewportState, "get" | "set" | "zoomAt" | "panBy">;
  clientToWorld(
    clientX: number,
    clientY: number,
  ): Result<Point<"world">, Rejection>;
  /**
   * Hit candidates under a client position, best first; empty when the position is not
   * measurable or no model is bound. Tolerances are CSS pixels. Below the
   * theme's `lodHidePortsBelow` ports are left out unless `opts.ports` says otherwise.
   */
  pick(
    clientX: number,
    clientY: number,
    opts?: Omit<PickOptions, "zoom">,
  ): HitCandidate[];
  /**
   * The node's body bounds on screen, in client coordinates, as a plain value:
   * a popover library can take it as a reference element. Undefined for an absent node
   * or while the container is not measurable.
   */
  nodeRect(id: NodeId): ViewRect | undefined;
  /**
   * The bounding square of a port's capture circle on screen, in client coordinates: centred
   * on the anchor, the capture radius on each side, the same size at every zoom. It answers at
   * any zoom, also while ports are hidden. Undefined for an absent port or while the container
   * is not measurable.
   */
  portRect(node: NodeId, port: PortId): ViewRect | undefined;
  /**
   * The entity under the pointer, or null. It follows the `"hover"` event; it is
   * view state only and never enters the model, a patch, a snapshot or history. Without
   * editing input (`input: false`) nothing is tracked and it stays null.
   */
  readonly hover: { get(): HoverTarget | null };
  /** Whether the view is locked. Changes raise `"lock"`. */
  readonly locked: boolean;
  /** Lock or unlock editing in this view; a no-op when the state is unchanged. */
  setLocked(locked: boolean): void;
  /** Painter registries, shared with the options when given. Changes repaint. */
  readonly painters: PainterRegistries;
  /** Geometry registrations, shared with the options when given. Changes repaint. */
  readonly geometry: GeometryRegistry;
  /** Router registrations, shared with the options when given. Changes repaint. */
  readonly routers: RouterRegistry;
  /** Route editors, shared with the options when given. Changes repaint. */
  readonly routeEditors: RouteEditorRegistry;
  /**
   * The app's own painters on the interaction layer, beside the previews the view draws there.
   * `invalidate("interaction")` repaints them after the state they read has changed.
   */
  readonly interactionPainters: Pick<InteractionPainters, "add">;
  /** App DOM aligned to the viewport. */
  readonly overlay: {
    attach(element: HTMLElement, anchor: OverlayAnchor): OverlayHandle;
  };
  /**
   * Show or clear a tool gesture preview (marquee, move ghosts). Repaints the interaction
   * layer only; the scene layer repaints when a move preview starts or ends. Previews are
   * never serialized and never reach the model.
   */
  setToolPreview(preview: ToolPreview | null): void;
  /**
   * This view's selection. Entities that leave the model drop out of it, and
   * changes repaint the scene layer and raise `"selection"`.
   */
  readonly selection: ViewSelection;
  /** Editor commands under stable IDs: the API, shortcuts and menus share them. */
  readonly commands: Pick<
    CommandRegistry,
    "run" | "availability" | "list" | "register"
  >;
  /**
   * Clipboard text for app export/import dialogs and a toolbar Paste button.
   * `on("paste")` reports every paste and duplicate, with the excluded external
   * connections; `on("clipboard-error")` reports a refused system clipboard.
   */
  readonly clipboard: ViewClipboard;
  /**
   * Subscribe to view events (`"viewport"`, `"selection"`, `"hover"`, `"lock"`,
   * `"context-menu"`); returns the unsubscribe function. `"context-menu"` fires on
   * a right-click, a touch long-press, or the menu key / Shift+F10. While any
   * listener is registered the browser's own context menu is suppressed.
   */
  on<K extends keyof ViewEventMap>(
    type: K,
    handler: (event: ViewEventMap[K]) => void,
  ): () => void;
  /**
   * Drop target for content the app drags in from outside the view (a component from its
   * own library, say): feed it the pointer with `update`, then `release` or `cancel`. The
   * view draws a ghost and raises one `"drop"` event; the app creates the node.
   */
  readonly dropTarget: DropTarget;
  /**
   * Read the CSS custom properties again. The view does this by itself when the colour scheme,
   * a class or a theme attribute changes; call it after anything it cannot notice, such as
   * swapping a stylesheet.
   */
  refreshTheme(): void;
  /**
   * Ask the decoration policy again about these nodes and connections and repaint, after app
   * state it reads outside the model (progress, live values) has changed.
   */
  invalidateDecorations(ids: readonly string[]): void;
  /** Install, replace or remove (`undefined`) the connection chooser; cancels a pending choice. */
  setConnectionChooser(chooser: ConnectionChooser | undefined): void;
  /** The interaction options in effect (defaults merged with the mount and runtime overrides). */
  interactionOptions(): InteractionOptions;
  /**
   * Change interaction options from the next input event on, for example `{ gridStep: undefined }`
   * to turn snapping off or `{ emptyDrag: "marquee" }`. Keys merge with earlier patches;
   * with `replace` the patch becomes the whole set of overrides, as at mount.
   */
  setInteractionOptions(
    patch: InteractionOptionsInput,
    opts?: { readonly replace?: boolean },
  ): void;
  /** Replace remote cursors/selections; repaints the interaction layer only. */
  setPresence(entries: readonly PresenceEntry[]): void;
  /**
   * The view's asset service: diagnostics, retry, invalidation, resolver replacement
   * Changes repaint the scene.
   */
  readonly assets: Pick<
    AssetService,
    "status" | "diagnostics" | "retry" | "invalidate" | "setResolver" | "stats"
  >;
  /**
   * Draw the graph into a PNG: the whole content (default), the visible area or the
   * selection, with the view's painters and theme at full detail whatever the zoom, and
   * without selection, hover, previews or presence. Waits for pictures still loading, up to
   * `timeoutMs`. Changes nothing in the view, the model or the history. The result lists what
   * could not be drawn; an empty area, an image over the browser's canvas limit (with the
   * largest scale that fits) and a disposed view are rejected.
   */
  exportImage(
    options?: ImageExportOptions,
  ): Promise<Result<ImageExport, ImageExportRejection>>;
  /** The zoom range in effect, inside the absolute bounds of the core viewport. */
  zoomLimits(): { readonly min: number; readonly max: number };
  /**
   * Replace the zoom limits; no argument restores the absolute bounds. Wheel,
   * pinch, programmatic zoom and fit follow from the next call on, and a zoom outside the
   * new range is pulled back inside it (the viewport notifies). Throws for unusable limits.
   */
  setZoomLimits(limits?: ZoomLimits): void;
  /**
   * The theme's tokens as the defaults, the page's CSS and the app set them; a derived token
   * left unset stays unset. `resolveTheme` (from `view/advanced`) gives the finished values.
   */
  theme(): ThemeTokens;
  /**
   * Patch the theme; repaints background and scene, never touches geometry. Override
   * tables merge per key, and a key set to `undefined` removes that override. With
   * `replace` the patch is applied to the default theme instead, as at mount, so earlier
   * patches no longer count.
   */
  setTheme(theme: ThemeInput, opts?: { readonly replace?: boolean }): void;
  /** Rename the root for assistive technology; without a label it is "Node editor". */
  setLabel(label?: string): void;
  /** Mark layers for repaint on the next frame. */
  invalidate(...layers: readonly LayerName[]): void;
  /** Cheap counters and timings for debugging and benchmarks. */
  renderStats(): RenderStats;
  /**
   * Tag the input being handled with a sequence number; `renderStats().lastPaintedInputSeq`
   * reports it once the next painted frame has drawn.
   */
  noteInput(seq: number): void;
  /** Geometry-scene work counters; undefined without a model (checks from the targeted invalidation rule). */
  geometryStats(): SceneStats | undefined;
  /** CSS size and pixel ratio the backing stores currently use. */
  metrics(): { width: number; height: number; dpr: number };
  /**
   * The view's root. It has the role `application` and the accessible name given by the
   * `label` option ("Node editor" by default); its `aria-label` may also be set directly.
   */
  readonly element: HTMLElement;
  readonly overlayElement: HTMLElement;
  readonly canvases: Readonly<Record<LayerName, HTMLCanvasElement>>;
  /**
   * What `shareSceneWith` of another view takes to use this view's geometry scene. Opaque;
   * undefined for a view mounted without a model.
   */
  readonly sceneShare: SceneShare | undefined;
  /** The minimap: a small picture of this view's area in a corner of the view. */
  readonly minimap: MinimapHandle;
  readonly disposed: boolean;
  dispose(): void;
}
