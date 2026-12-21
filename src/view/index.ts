// Framework-independent browser view (Canvas2D symbol renderer, tools, overlays): what
// app code needs to mount and customize an editor. Core names come from `@paceholder/nodeeditor-js` and
// building blocks from `@paceholder/nodeeditor-js/view/advanced`; no name has two paths.
// Browser APIs may only be touched during explicit mount, never at import time.

export type {
  ConnectionChoiceOption,
  ConnectionChoiceRequest,
  ConnectionChooser,
} from "./interact/choice/choice-types.js";
export type {
  CopyArgs,
  PasteArgs,
} from "./interact/clipboard/clipboard-commands.js";
export type {
  ClipboardEventMap,
  ClipboardOptions,
  CopyOutcome,
  CopyReport,
  PasteOutcome,
  PasteReport,
  SystemClipboard,
  TextSink,
} from "./interact/clipboard/clipboard-types.js";
export type { ViewClipboard } from "./interact/clipboard/view-clipboard.js";
export type { NudgeArgs } from "./interact/commands/builtin-commands.js";
export { COMMAND_IDS } from "./interact/commands/builtin-commands.js";
export type {
  CommandContext,
  CommandInfo,
  CommandOutcome,
  CommandRegistry,
  EditorCommand,
} from "./interact/commands/command-registry.js";
export type {
  EditableModel,
  HistoryModel,
} from "./interact/commands/editable-model.js";
export { hasHistory } from "./interact/commands/editable-model.js";
export type {
  GroupArgs,
  RenameGroupArgs,
} from "./interact/commands/group-commands.js";
export type {
  KeyBinding,
  KeyLike,
  Keymap,
  Platform,
  ResolvedKey,
} from "./interact/commands/keymap.js";
export { DEFAULT_KEYMAP } from "./interact/commands/keymap.js";
export type {
  MirrorArgs,
  RotateArgs,
} from "./interact/commands/transform-commands.js";
export type {
  AvailabilityEvent,
  ConnectionRejectedEvent,
  ContextMenuEvent,
  ContextMenuInvocation,
  ContextMenuTarget,
  GestureCancelledEvent,
  GroupTitleEditEvent,
  PaintErrorEvent,
  ViewEventMap,
} from "./interact/context-menu/context-menu-types.js";
export type {
  ControlsButtonName,
  ControlsCorner,
  ControlsIcon,
  ControlsOptions,
} from "./interact/controls/controls-controller.js";
export type {
  DropEvent,
  DropItem,
  DropResult,
  DropTarget,
} from "./interact/drop-target/drop-types.js";
export type {
  HoverEvent,
  HoverTarget,
} from "./interact/hover/hover-types.js";
export type {
  OverlayAnchor,
  OverlayHandle,
  OverlayPointerMode,
} from "./interact/overlay/overlay-host.js";
export type { OverlayPlacement } from "./interact/overlay/placement.js";
export type { PresenceEntry } from "./interact/overlay/presence.js";
export { createOrthogonalSegmentEditor } from "./interact/route-edit/orthogonal-segment-editor.js";
export type {
  ReadonlySelection,
  SelectionChange,
  SelectionEvent,
  SelectionKey,
  SelectionModel,
} from "./interact/selection/selection-model.js";
export {
  connectionKey,
  nodeKey,
} from "./interact/selection/selection-model.js";
export type {
  SelectedEntity,
  SelectionState,
  ViewSelection,
} from "./interact/selection/view-selection.js";
export type { AutoPanOptions } from "./interact/tools/auto-pan.js";
export { defaultToolSlots } from "./interact/tools/default-tools.js";
export type { HoldToConnectOptions } from "./interact/tools/hold-to-connect.js";
export type {
  GroupOptions,
  InteractionOptions,
  InteractionOptionsInput,
  ReconnectOptions,
} from "./interact/tools/interaction-options.js";
export { DEFAULT_INTERACTION_OPTIONS } from "./interact/tools/interaction-options.js";
export type { ToolSlot } from "./interact/tools/tool-router.js";
// Writing a tool (the contract, the slot factory, the built-in tools) is in view/advanced.
export type {
  CancelReason,
  CandidateState,
  ConnectCandidate,
  ConnectionEvaluation,
  Modifiers,
  ToolPreview,
} from "./interact/tools/tool-types.js";
export type { InputOptions, ViewHandle, ViewOptions } from "./mount-view.js";
export { mountView } from "./mount-view.js";
export type { FrameClock, LayerName } from "./platform/frame-scheduler.js";
export type { ViewModel } from "./platform/model-binding.js";
export type { RenderStats } from "./platform/render-stats.js";
export type { ViewRect } from "./platform/view-rect.js";
export type { ViewportState } from "./platform/viewport-state.js";
export type { ZoomLimits } from "./platform/zoom-limits.js";
export type {
  AssetService,
  AssetStats,
} from "./render/assets/asset-service.js";
export type {
  AssetDiagnostic,
  AssetDrawer,
  AssetFailureCode,
  AssetOptions,
  AssetResolver,
  AssetSource,
  AssetStatus,
  DrawResult,
} from "./render/assets/asset-types.js";
export type { SvgInfo, SvgScreen } from "./render/assets/svg-safety.js";
export { screenSvg } from "./render/assets/svg-safety.js";
export {
  arrowsAtHeads,
  defaultDecorations,
} from "./render/decorations/decoration-presets.js";
export type {
  ConnectionAnchor,
  ConnectionDecoration,
  ConnectionDecorationInput,
  Decoration,
  DecorationDetail,
  DecorationPainter,
  DecorationPaintInput,
  DecorationPlace,
  DecorationPolicy,
  DecorationScale,
  NodeAnchor,
  NodeDecoration,
  NodeDecorationInput,
} from "./render/decorations/decoration-types.js";
export type {
  ImageExport,
  ImageExportMissing,
} from "./render/export/export-run.js";
export type { ImageExportRejection } from "./render/export/export-size.js";
export type { InteractionPainter } from "./render/paint/interaction-painters.js";
export type {
  DetailLevel,
  DetailPolicy,
} from "./render/paint/level-of-detail.js";
export type { ItemState } from "./render/paint/scene-layer.js";
export type { CardPainterOptions } from "./render/presets/card-painter.js";
export { createCardPainter } from "./render/presets/card-painter.js";
export type { ConnectionPainterOptions } from "./render/presets/connection-painter.js";
export { createConnectionPainter } from "./render/presets/connection-painter.js";
export { createGroupFramePainter } from "./render/presets/group-frame-painter.js";
export type { ImageSymbolPainterOptions } from "./render/presets/image-symbol-painter.js";
export {
  createImageSymbolPainter,
  payloadString,
} from "./render/presets/image-symbol-painter.js";
export type { PortGlyphOptions } from "./render/presets/port-glyph-painter.js";
export { createPortGlyphPainter } from "./render/presets/port-glyph-painter.js";
export type { PaintFrame } from "./render/primitives/frame.js";
export type {
  BackgroundPainter,
  ConnectionPainter,
  ConnectionPaintInput,
  GroupFramePainter,
  GroupFramePaintInput,
  NodePainter,
  NodePaintInput,
  PortGlyphInput,
  PortGlyphPainter,
} from "./render/registries/painter-types.js";
export type {
  DecorationRegistry,
  PainterRegistries,
  PainterRegistry,
  PainterSlot,
} from "./render/registries/painters.js";
export { createPainterRegistries } from "./render/registries/painters.js";
export type {
  RouteCursor,
  RouteEditContext,
  RouteEditor,
  RouteEditorRegistry,
  RouteHandle,
  RouteView,
} from "./render/registries/route-editor-registry.js";
export { createRouteEditorRegistry } from "./render/registries/route-editor-registry.js";
export type { ResolvedStyle, Styled } from "./render/theme/resolve-style.js";
export type {
  GridPattern,
  GroupStyleTokens,
  PortShape,
  StyleTokens,
  ThemeInput,
  ThemeTokens,
} from "./render/theme/tokens.js";
export { DEFAULT_THEME, mergeTheme } from "./render/theme/tokens.js";
export type { ViewControlsHandle } from "./view-controls.js";
export { mountViewControls } from "./view-controls.js";
export type { ImageExportOptions } from "./view-export.js";
export type {
  MinimapHandle,
  MinimapOptions,
  MinimapPlacement,
} from "./view-types.js";
