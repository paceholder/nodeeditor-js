import { describe, expect, it } from "vitest";
import {
  CONTROL_ATTRIBUTE,
  isTypingTarget,
  POINTER_MODE_ATTRIBUTE,
  targetRole,
} from "./input-scope.js";

// Element-like stand-ins: the classification reads tag names, types and attributes only.
interface Fake {
  tagName: string;
  type?: string;
  isContentEditable?: boolean;
  parentNode: unknown;
  attrs: Record<string, string>;
  getAttribute(name: string): string | null;
}
const el = (
  tagName: string,
  parentNode: unknown,
  attrs: Record<string, string> = {},
  type?: string,
): Fake => ({
  tagName,
  parentNode,
  attrs,
  ...(type !== undefined && { type }),
  getAttribute(name) {
    return this.attrs[name] ?? null;
  },
});

const root = el("DIV", null);
const overlay = el("DIV", root);
// Fakes stand in for DOM nodes; the classification only walks `parentNode`.
const roleOf = (target: Fake | null, layer: Fake) =>
  targetRole(target as unknown as EventTarget, layer);
const attached = (mode: string) =>
  el("DIV", overlay, { [POINTER_MODE_ATTRIBUTE]: mode });

describe("overlay pointer modes", () => {
  it("a part of a controls overlay that is not a control acts as the canvas", () => {
    const content = attached("controls");
    const padding = el("SPAN", content);
    expect(roleOf(content, overlay)).toBe("canvas");
    expect(roleOf(padding, overlay)).toBe("canvas");
  });

  it("buttons, links, form fields and marked elements in a controls overlay keep their input", () => {
    const content = attached("controls");
    const button = el("BUTTON", content);
    expect(roleOf(button, overlay)).toBe("control");
    // Text inside a button is part of the button.
    expect(roleOf(el("SPAN", button), overlay)).toBe("control");
    expect(roleOf(el("A", content), overlay)).toBe("control");
    expect(roleOf(el("INPUT", content, {}, "range"), overlay)).toBe("control");
    const custom = el("DIV", content, { [CONTROL_ATTRIBUTE]: "" });
    expect(roleOf(el("DIV", custom), overlay)).toBe("control");
  });

  it("a field being typed into is a typing target inside and outside the overlay", () => {
    expect(roleOf(el("INPUT", attached("controls"), {}, "text"), overlay)).toBe(
      "typing",
    );
    expect(roleOf(el("TEXTAREA", root), overlay)).toBe("typing");
  });

  it("an overlay in all mode, or with no mode, keeps every press", () => {
    expect(roleOf(el("SPAN", attached("all")), overlay)).toBe("captured");
    expect(roleOf(el("SPAN", el("DIV", overlay)), overlay)).toBe("captured");
  });

  it("the canvas and the overlay layer itself are the canvas", () => {
    expect(roleOf(el("CANVAS", root), overlay)).toBe("canvas");
    expect(roleOf(overlay, overlay)).toBe("canvas");
    expect(roleOf(null, overlay)).toBe("canvas");
  });
});

describe("typing targets", () => {
  it("only text-like inputs, text areas, selects and editable content take typed keys", () => {
    for (const type of [
      "text",
      "number",
      "search",
      "email",
      "date",
      "password",
    ]) {
      expect(isTypingTarget(el("INPUT", root, {}, type) as never), type).toBe(
        true,
      );
    }
    for (const type of [
      "checkbox",
      "radio",
      "range",
      "button",
      "color",
      "submit",
    ]) {
      expect(isTypingTarget(el("INPUT", root, {}, type) as never), type).toBe(
        false,
      );
    }
    expect(isTypingTarget(el("SELECT", root) as never)).toBe(true);
    expect(isTypingTarget(el("BUTTON", root) as never)).toBe(false);
    const editable = { ...el("DIV", root), isContentEditable: true };
    expect(isTypingTarget(editable as never)).toBe(true);
  });
});
