/**
 * In-place editor of a group title: one text field in the overlay, over the title on the
 * frame's top edge, where the default painter draws it. It has no border of its own: the
 * title turns into editable text with a caret, and the field covers the border as the
 * painter's gap does. It is as wide as its text plus that gap, growing as letters are typed,
 * up to the pin.
 *
 * Enter and leaving the field commit the text as one rename when it differs from the
 * current title; Escape closes without a change. The field is created on demand and
 * removed when it closes, so nothing exists in the DOM while no title is being edited.
 * Graph shortcuts and gestures never reach it: the input scoping leaves text fields and
 * overlay content to themselves. The editor closes without committing when its group is
 * removed or changed by any edit while it is open.
 */
import {
  type GeometryScene,
  type GraphReader,
  type GroupId,
  groupPinBox,
  MAX_GROUP_TITLE_LENGTH,
} from "../../../core/index.js";
import {
  GROUP_EDGE_GAP_PX,
  groupTitleStart,
} from "../../render/presets/group-frame-painter.js";
import { resolveGroupStyle } from "../../render/theme/resolve-style.js";
import type { ThemeTokens } from "../../render/theme/tokens.js";
import type { OverlayAnchor, OverlayHandle } from "./overlay-host.js";

/** The narrowest the field gets, CSS pixels at zoom 1 (an empty title stays clickable). */
const MIN_WIDTH = 40;
/** Room after the text for the caret. */
const CARET = 2;

export interface GroupTitleEditorDeps {
  readonly document: Document;
  attach(element: HTMLElement, anchor: OverlayAnchor): OverlayHandle;
  readonly reader: GraphReader;
  readonly scene: Pick<GeometryScene, "group" | "groupMetrics">;
  readonly theme: () => ThemeTokens;
  /** Commit the new title; called only when it differs from the current one. */
  rename(group: GroupId, title: string): void;
  /** Give keyboard focus back to the editor's root after the field closes. */
  focusView(): void;
  /** The group whose title is edited changed (undefined: none); the painted title hides. */
  editingChanged(group: GroupId | undefined): void;
}

export interface GroupTitleEditor {
  /** Open on `group`; false when the group has no frame. Replaces an open editor. */
  open(group: GroupId): boolean;
  /** The group being edited, if any. */
  editing(): GroupId | undefined;
  /** Close without committing. */
  cancel(): void;
  /** Groups a committed change touched: an editor on one of them closes. */
  groupsChanged(ids: readonly string[]): void;
  dispose(): void;
}

export function createGroupTitleEditor(
  deps: GroupTitleEditorDeps,
): GroupTitleEditor {
  let open:
    | { group: GroupId; field: HTMLInputElement; handle: OverlayHandle }
    | undefined;

  // A press anywhere else ends the edit like leaving the field does. The canvas keeps
  // the focus where it is on a press, so `blur` alone would leave the field open over a
  // frame that the gesture is about to move. Capture phase: the title is committed
  // before the press starts a gesture.
  const pressOutside = (event: Event): void => {
    if (open && event.target !== open.field) close(true);
  };

  /** Remove the field; `commit` decides whether its text becomes the title. */
  function close(commit: boolean): void {
    const current = open;
    if (!current) return;
    // Cleared first: removing a focused field fires `blur`, which must not commit again.
    open = undefined;
    deps.document.removeEventListener("pointerdown", pressOutside, true);
    const hadFocus = deps.document.activeElement === current.field;
    const title = current.field.value;
    current.handle.dispose();
    deps.editingChanged(undefined);
    if (hadFocus) deps.focusView();
    if (commit && title !== deps.reader.getGroup(current.group)?.title)
      deps.rename(current.group, title);
  }

  return {
    open(group) {
      close(true);
      const entry = deps.scene.group(group);
      if (!entry) return false;
      const theme = deps.theme();
      const style = resolveGroupStyle(theme, entry.record.style);
      const strip = entry.titleStrip;
      // World units at zoom 1: the anchor scales the field with the zoom, like the painted title.
      const pin = groupPinBox(entry.frame, deps.scene.groupMetrics, 1);
      const gap = GROUP_EDGE_GAP_PX;
      const left = groupTitleStart(entry.frame, theme, 1) - gap;
      const field = deps.document.createElement("input");
      field.type = "text";
      field.value = entry.record.title;
      field.maxLength = MAX_GROUP_TITLE_LENGTH;
      field.setAttribute("aria-label", "Group title");
      field.spellcheck = false;
      // No border and no ring: the field looks like the painted title it covers, on the
      // frame's own fill, and the caret and the selected text show that it has focus.
      // The upper half lies outside the frame, on the canvas; the lower half on the fill.
      const widest = Math.max(MIN_WIDTH, pin.x - gap - left);
      const measure = deps.document.createElement("canvas").getContext("2d");
      if (measure) measure.font = theme.font;
      // The text's width, the gap on both sides and room for the caret.
      const fitWidth = (): void => {
        const text = measure?.measureText(field.value).width ?? widest;
        const w = Math.min(widest, Math.max(MIN_WIDTH, text + 2 * gap + CARET));
        field.style.width = `${w}px`;
      };
      field.style.cssText =
        `box-sizing:border-box;` +
        `height:${strip.h}px;margin:0;padding:0 ${gap}px;font:${theme.font};` +
        `color:${style.groupTitleColor};caret-color:${theme.selectionColor};` +
        `background:linear-gradient(transparent 50%,${style.groupFill} 50%),` +
        `${theme.backgroundColor};border:0;outline:none;`;
      field.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          close(true);
        } else if (event.key === "Escape") {
          event.preventDefault();
          close(false);
        }
      });
      fitWidth();
      field.addEventListener("input", fitWidth);
      field.addEventListener("blur", () => close(true));
      const handle = deps.attach(field, {
        kind: "world",
        point: { x: left, y: strip.y },
        scale: true,
      });
      open = { group, field, handle };
      deps.editingChanged(group);
      deps.document.addEventListener("pointerdown", pressOutside, true);
      field.focus();
      field.select();
      return true;
    },
    editing: () => open?.group,
    cancel: () => close(false),
    groupsChanged(ids) {
      if (open && ids.includes(open.group)) close(false);
    },
    dispose: () => close(false),
  };
}
