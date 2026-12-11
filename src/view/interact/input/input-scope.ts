/**
 * Input scoping: which DOM events belong to the editor. Keyboard listeners live
 * on the focusable root, never on `window`, so two editors on a page do not share
 * shortcuts; keys typed into a field, `contentEditable` hosts (overlay editors included)
 * and IME composition are left to the page.
 *
 * Host content in the overlay is sorted by `targetRole`: a control in it handles its own
 * input, an overlay in `"all"` pointer mode keeps every pointer event, and the rest of a
 * `"controls"` overlay is treated as the canvas underneath.
 */

/** The attribute the overlay host writes on each attached element: its pointer mode. */
export const POINTER_MODE_ATTRIBUTE = "data-nodeeditor-pointer";
/** Marks a host element as a control in a `"controls"` overlay (a custom slider). */
export const CONTROL_ATTRIBUTE = "data-nodeeditor-control";

/** Input types that take typed text; every other input (checkbox, range...) does not. */
const TYPING_INPUT_TYPES = new Set([
  "text",
  "search",
  "email",
  "url",
  "tel",
  "password",
  "number",
  "date",
  "datetime-local",
  "month",
  "time",
  "week",
]);
const TYPING_TAGS = new Set(["TEXTAREA", "SELECT"]);
const CONTROL_TAGS = new Set([
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "BUTTON",
  "A",
  "LABEL",
]);

interface ElementLike {
  readonly tagName?: string;
  readonly type?: string;
  readonly isContentEditable?: boolean;
  readonly parentNode?: unknown;
  getAttribute?(name: string): string | null;
}

const asElement = (value: unknown): ElementLike | undefined => {
  const el = value as ElementLike | null | undefined;
  return el && typeof el.tagName === "string" ? el : undefined;
};

/**
 * True for an element that takes typed text: a text area, a select, editable content, or
 * an input of a text-like type. A checkbox, radio button, range or button is not one.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = asElement(target);
  if (!el) return false;
  if (el.isContentEditable === true) return true;
  if (TYPING_TAGS.has(el.tagName ?? "")) return true;
  return (
    el.tagName === "INPUT" &&
    TYPING_INPUT_TYPES.has((el.type ?? "text").toLowerCase())
  );
}

/** Keyboard events the editor may act on. */
export function shouldHandleKey(event: KeyboardEvent): boolean {
  // keyCode 229 is how browsers report keys consumed by an IME.
  if (event.isComposing || event.keyCode === 229) return false;
  return !isTypingTarget(event.target);
}

/**
 * True when the event came from host DOM placed in the overlay (not the overlay layer
 * itself), whatever its pointer mode.
 */
export function isOverlayContent(
  target: EventTarget | null,
  overlay: unknown,
): boolean {
  return attachedPath(target, overlay) !== undefined;
}

/**
 * What a pointer event's target is to the editor:
 * - `canvas`: the canvas, or a part of a `"controls"` overlay that is not a control;
 * - `control`: a control in a `"controls"` overlay, which handles its own input;
 * - `typing`: a field that takes typed text, inside or outside the overlay;
 * - `captured`: anything in an overlay in `"all"` pointer mode.
 */
export type TargetRole = "canvas" | "control" | "typing" | "captured";

export function targetRole(
  target: EventTarget | null,
  overlay: unknown,
): TargetRole {
  const path = attachedPath(target, overlay);
  if (!path) return isTypingTarget(target) ? "typing" : "canvas";
  const attached = path[path.length - 1];
  if (attached?.getAttribute?.(POINTER_MODE_ATTRIBUTE) !== "controls") {
    return "captured";
  }
  if (isTypingTarget(target)) return "typing";
  return path.some(isControl) ? "control" : "canvas";
}

const isControl = (el: ElementLike): boolean =>
  el.isContentEditable === true ||
  CONTROL_TAGS.has(el.tagName ?? "") ||
  el.getAttribute?.(CONTROL_ATTRIBUTE) != null;

/**
 * The elements from the target up to the attached overlay element (a child of the overlay
 * layer), or undefined when the target is not inside the overlay's host content.
 */
function attachedPath(
  target: EventTarget | null,
  overlay: unknown,
): ElementLike[] | undefined {
  const path: ElementLike[] = [];
  let node: unknown = target;
  while (node !== null && node !== undefined) {
    if (node === overlay) return path.length > 0 ? path : undefined;
    const el = asElement(node);
    if (el) path.push(el);
    node = (node as { parentNode?: unknown }).parentNode;
  }
  return undefined;
}
