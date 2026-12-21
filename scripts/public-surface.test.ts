import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * The entries export only names app code needs. Names that were judged internal and removed
 * must not come back, and the number of exports per entry may not grow without a decision
 * (raise the ceiling in the same change that adds a name, with its reason).
 */
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const ENTRIES = {
  core: { source: "src/core/index.ts", built: "core/index.js" },
  view: { source: "src/view/index.ts", built: "view/index.js" },
  advanced: { source: "src/view/advanced.ts", built: "view/advanced.js" },
  react: { source: "src/react/index.ts", built: "react/index.js" },
  dataflow: { source: "src/dataflow/index.ts", built: "dataflow/index.js" },
} as const;
type Entry = keyof typeof ENTRIES;

/**
 * Ceilings for every exported name (values and types) and for runtime values alone.
 * Core rose by three names and one value for the submission intent decoder
 * (`decodeIntents`, `Intent`, `IntentKind`), which the app code of an external adapter needs
 * to map a submitted patch to backend calls.
 * Core rose by twelve names and one value for the snapshot model, the first external
 * adapter an app can use (`createSyncedModel`, `SyncedModel`, `SyncedModelOptions`,
 * `SyncHistoryOptions`, `BackendAnswer`, `BackendHistoryRequest`, `PendingEdit`,
 * `PendingEditState`, `SyncOutcome`, `SyncResult`, `QueuedSync`, `SyncLogEntry`), and by one
 * name each for the `resync-requested` and `conflict` events it publishes
 * (`ResyncRequestedEvent`, `ConflictEvent`).
 * Core rose by three names for delegated node creation, which app code whose backend names
 * nodes must type: the intent its `onDelegate` callback receives (`DelegatedIntent`; its
 * members are reached by narrowing on `kind`), the option union that turns it on
 * (`SyncCreationOptions`) and the placeholder `placeholders()` lists
 * (`CreationPlaceholder`).
 * Core rose by one name for the unconfirmed flag (`UnconfirmedIds`, what the snapshot
 * model's `unconfirmed()` returns): app code that paints or reports unconfirmed entities
 * outside a mounted view reads it directly; the view reads it for its painters.
 * Core rose by two names that the built declarations of `SyncedModelOptions` refer to
 * (`GraphModelSettings`, `SyncAdapterBaseOptions`); without them a consumer's own
 * declaration build can fail with TS2742.
 * Core rose by thirteen names and six values for groups, which are model entities app code
 * reads, validates and paints: the record and its ID (`GroupRecord`, `GroupId`, `groupId`,
 * `validateGroupRecord`, `MAX_GROUP_TITLE_LENGTH`, `GroupFieldChanges`), the scene's frame
 * entries and hits (`GroupEntry`, `GroupHit`, `GroupFramePart`), and the frame geometry a
 * custom frame painter or headless app code needs (`GroupFrameMetrics`, `groupFrame`,
 * `groupTitleStrip`, `groupLockBox`).
 * View rose by nine names and one value for groups: the frame painter contract and its
 * default (`GroupFramePainter`, `GroupFramePaintInput`, `createGroupFramePainter`), the
 * group colors of the theme (`GroupStyleTokens`), the options that turn drag membership
 * and the title editor on or off, with the partial form the app passes (`GroupOptions`,
 * `InteractionOptionsInput`), the arguments of the group commands (`GroupArgs`,
 * `RenameGroupArgs`) and the event an app's editor answers (`GroupTitleEditEvent`).
 * Advanced rose by one name and one value for the built-in tool that handles the lock
 * icon and title double-click of a group frame (`createGroupFrameTool`), exported with
 * the other built-in tools for apps that reorder them.
 * Core rose by one name for the model option `capabilityDefaults` (`CapabilityDefaults`):
 * `GraphModelSettings` refers to it, and the app builds the value it passes.
 * Endpoint reconnection added one name to view (`ReconnectOptions`, the partial form of
 * the `reconnect` interaction option the app passes to turn it on) and one name and one value
 * to advanced (`reconnectTool`, the built-in tool, exported with the others).
 * Group pins added one name and one value to core (`groupPinBox`, beside `groupLockBox`, so
 * a custom view can place the icon).
 * Shared icons added two names and two values to advanced (`drawPadlock`, `drawPin`), so a
 * legend of the app or a custom painter draws the same padlock and pin as the library.
 * Overlay pointer modes added one type name to view (`OverlayPointerMode`), the type of the
 * new `pointer` field on overlay anchors.
 * The default icon tint added one name and one value to advanced (`iconTintOf`), so a custom
 * painter that draws icons uses the same rule as the image-symbol preset.
 * The drop target added four type names to view (`DropTarget`, `DropItem`, `DropResult`,
 * `DropEvent`), the shapes of `view.dropTarget` and of the `"drop"` event.
 * Background patterns added one type name to view (`GridPattern`), the type of the theme's
 * `gridPattern` token, like `PortShape` for `portShape`.
 * The minimap and the controls panel added nine names and one value to view: the minimap's
 * options, handle and placement (`MinimapOptions`, `MinimapHandle`, `MinimapPlacement`), the
 * plain panel (`mountViewControls`, `ViewControlsHandle`) and the types of its options
 * (`ControlsOptions`, `ControlsCorner`, `ControlsButtonName`, `ControlsIcon`; the React
 * component takes the same names from here). Advanced got eight names and four values for the controller every rendering of the panel shares (`createControlsController`, its state and target types, the icon paths, the default labels and zoom step).
 * The connection kind from the ports added one name and one value to core
 * (`kindFromSharedType`), the ready-made function for the default policy's `kindOf` option.
 * Port signatures changed core by a net one name and one value: added `findPort` (a value,
 * the lookup of a node's port by its name, which app code uses to address a pin of a symbol),
 * `CardSideOf` (the type of the card's `sideOf` option) and `CardLayout` (the card layout,
 * once `Orientation`); removed `Orientation` (renamed) and the port direction type (ports
 * have no direction).
 * Wires that leave a group added one name and one value to core (`exitFrame`, the group frame
 * a connection leaves at one end), so a custom preview fills route ends as the scene does.
 * The optional dataflow entry starts at fourteen names and ten values: the port helpers
 * (`inputPort`, `outputPort`), the policy and its rule (`policy`, `compatible`), the card
 * (`card`), the readers (`outputOf`, `inputOf`, `inputsOf`, `outputsOf`, `flowOf`), the
 * signature they write (`DataflowSignature`) and the option types an app passes
 * (`DataflowPortOptions`, `DataflowPolicyOptions`, `DataflowCardOptions`).
 * Dataflow rose by one name and one value for its connection direction policy (`direction`),
 * so the direction from an output to an input lives with the other dataflow meanings.
 * Core rose by one name for the node status record (`NodeStatus`), which app code writes
 * when it sets or clears a node's status.
 * Core rose by three names for the connection direction policy, which app code writes and
 * whose answers decorations read: the policy (`ConnectionDirectionPolicy`), what it is given
 * (`ConnectionNeighbours`) and what it answers (`ConnectionDirection`).
 * View rose by sixteen names and two values for decorations, which app code chooses and
 * draws: the view option and what it decides (`DecorationPolicy`, `Decoration`,
 * `NodeDecoration`, `ConnectionDecoration`, `NodeAnchor`, `ConnectionAnchor`), what it is
 * given (`NodeDecorationInput`, `ConnectionDecorationInput`), the painter contract and its
 * registry (`DecorationPainter`, `DecorationPaintInput`, `DecorationPlace`, `DecorationScale`,
 * `DecorationDetail`, `DecorationRegistry`), the default policy (`defaultDecorations`) and
 * the helper that puts arrows at a connection's heads (`arrowsAtHeads`). It fell by one
 * when `DiagnosticBadge` went with the badge row. The advanced names and values rose by two when
 * `resolveStyle` became `resolveNodeStyle`, `resolvePortStyle` and `resolveConnectionStyle`,
 * one per kind of entity, so a port can be styled with its node; view kept its count as
 * `Styled` replaced `StyleKey`.
 * Core rose by one name and one value for connections whose ends lie on one point
 * (`endsCoincide`): the view draws no wire for them and a view of the app's own has to agree.
 * View rose by one name for hold to connect (`HoldToConnectOptions`, the value of the
 * `holdToConnect` tool option an app passes to turn it on), like `ReconnectOptions`.
 * Advanced rose by one value and two names for the controls panel's themed look
 * (`applyControlsLook`, `ControlsLookTarget`), which the React panel shares with the DOM one.
 * View rose by four names for the image export: the options, the result, what it lists as
 * missing and the rejection of `view.exportImage` (`ImageExportOptions`, `ImageExport`,
 * `ImageExportMissing`, `ImageExportRejection`).
 * Core rose by three names and two values so a preview builds group frames with the scene's
 * own rules, like `exitFrame`: the frame around a group's members (`membersFrame`, with
 * `GroupMembersSource`, where it reads them) and a node entry moved by an offset
 * (`translateNodeEntry`).
 */
const MAX_NAMES: Record<Entry, number> = {
  core: 336,
  view: 179,
  advanced: 112,
  react: 26,
  dataflow: 15,
};
const MAX_VALUES: Record<Entry, number> = {
  core: 122,
  view: 23,
  advanced: 59,
  react: 16,
  dataflow: 11,
};

/** Removed or renamed. `ToolOptions` and its relatives became `InteractionOptions`.
 * Removed as internal: low-level math, record checks, reserved ID kinds, tool internals.
 * `groupId` and `GroupId` left this list when groups became model entities. `Orientation`
 * was renamed `CardLayout`, since an orientation is a port's angle in degrees. */
const REMOVED: Record<Entry, string[]> = {
  core: [
    "checkDpr",
    "checkConnectionEndpoints",
    "checkPortOwnership",
    "createRouteRegistry",
    "defaultLimit",
    "deviceToViewport",
    "ID_KINDS",
    "inflateRect",
    "intersectRects",
    "isFinitePath",
    "isFinitePoint",
    "isFiniteRect",
    "isFiniteSize",
    "isFiniteVec2",
    "isInWorldRange",
    "isQuarterTurns",
    "isValidShape",
    "MAX_WORLD_COORD",
    "memberKey",
    "MemberKey",
    "normalizeRoute",
    "Orientation",
    "placeholderGeometry",
    "RecordLookup",
    "RouteRegistry",
    "RouteRegistryOptions",
    "SceneLayer",
    "valueId",
    "ValueId",
  ],
  view: [
    "DEFAULT_AUTO_PAN",
    "DEFAULT_TOOL_OPTIONS",
    "ToolOptions",
    "ToolOptionsInput",
    "ViewState",
  ],
  advanced: [
    "applySelectionChange",
    "armedVelocity",
    "attachClipboardEvents",
    "autoPanVelocity",
    "AutoPanArm",
    "choiceOptions",
    "CLIPBOARD_COMMAND_IDS",
    "ClipboardEvents",
    "ClipboardEventsDeps",
    "copiedPlacement",
    "createInteractionLayer",
    "InteractionLayer",
    "createHiddenIds",
    "createPreviewHost",
    "DEFAULT_PASTE_STEP",
    "detectPlatform",
    "diagnosticsOf",
    "duplicatePlacement",
    "EMPTY_VIEW_STATE",
    "fixedFor",
    "hitsResizeHandle",
    "HiddenIds",
    "INITIAL_PLACEMENT",
    "isEditable",
    "LONG_PRESS_IDLE",
    "LongPressAction",
    "LongPressInput",
    "LongPressState",
    "LongPressStep",
    "longPressStep",
    "PlacementState",
    "pastePlacement",
    "PreviewHost",
    "registerClipboardCommands",
    "registerTransformCommands",
    "RESIZE_HANDLE_ORDER",
    "RESIZE_HANDLE_PX",
    "resizeHandleEntry",
    "ResizeResult",
    "ResizeStart",
    "ResizeState",
    "ResizeStep",
    "resizeStep",
    "resizeTargetOf",
    "resolveToolOptions",
    "sizeLimitsOf",
    "SizeLimitsLookup",
    "startArm",
    "systemClipboardOf",
    "TRANSFORM_COMMAND_IDS",
    "updateArm",
  ],
  react: [],
  dataflow: [],
};

/** Every exported name of each entry, values and types, as the compiler sees them. */
function exportedNames(): Record<Entry, Set<string>> {
  const files = Object.values(ENTRIES).map((e) => join(ROOT, e.source));
  const program = ts.createProgram(files, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    noEmit: true,
    skipLibCheck: true,
    types: [],
  });
  const checker = program.getTypeChecker();
  const out = {} as Record<Entry, Set<string>>;
  for (const [entry, { source }] of Object.entries(ENTRIES) as [
    Entry,
    (typeof ENTRIES)[Entry],
  ][]) {
    const file = program.getSourceFile(join(ROOT, source));
    const symbol = file && checker.getSymbolAtLocation(file);
    if (!symbol) throw new Error(`no module symbol for ${source}`);
    out[entry] = new Set(
      checker.getExportsOfModule(symbol).map((s) => s.getName()),
    );
  }
  return out;
}

let out = "";
const values = {} as Record<Entry, string[]>;

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), "nodeeditor-surface-"));
  execFileSync("npx", ["tsup", "--no-dts", "--out-dir", out], {
    stdio: "ignore",
  });
  for (const [entry, { built }] of Object.entries(ENTRIES) as [
    Entry,
    (typeof ENTRIES)[Entry],
  ][]) {
    const mod = (await import(pathToFileURL(join(out, built)).href)) as Record<
      string,
      unknown
    >;
    values[entry] = Object.keys(mod);
  }
}, 120_000);

afterAll(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

const NAMES = exportedNames();
const entries = Object.keys(ENTRIES) as Entry[];

describe("public surface", () => {
  it("names judged internal and removed do not come back to any entry", () => {
    for (const entry of entries) {
      expect(
        REMOVED[entry].filter((n) => NAMES[entry].has(n)),
        `${entry} declarations`,
      ).toEqual([]);
      expect(
        REMOVED[entry].filter((n) => values[entry]?.includes(n)),
        `${entry} built output`,
      ).toEqual([]);
    }
  });

  it("the number of exported names per entry stays at or below the settled ceiling", () => {
    for (const entry of entries) {
      expect(NAMES[entry].size, entry).toBeLessThanOrEqual(MAX_NAMES[entry]);
    }
  });

  it("the number of runtime values in each built entry stays at or below the settled ceiling", () => {
    for (const entry of entries) {
      expect(values[entry]?.length ?? 0, entry).toBeLessThanOrEqual(
        MAX_VALUES[entry],
      );
    }
  });
});
