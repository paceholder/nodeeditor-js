// Plain HTML controls inside nodes: a toggle button on every Switch and a number field on
// every Level. Each is one element attached to the view's overlay with a node anchor, so
// the view moves it with the node while it is dragged, panned and zoomed. An edit is one
// `model.updateNode` call: one undo step.
import type { GraphModel, NodeId, NodeRecord } from "@paceholder/nodeeditor-js";
import type { OverlayHandle, ViewHandle } from "@paceholder/nodeeditor-js/view";
import { isOn, LEVEL, levelValue, SWITCH, withField } from "./model.js";

export interface ControlOptions {
  /** Shown at all (the page also hides them when zoomed out). */
  readonly visible: boolean;
}

interface Control {
  readonly handle: OverlayHandle;
  /** Show the node's current payload. */
  readonly refresh: (node: NodeRecord) => void;
}

function switchControl(
  model: GraphModel,
  view: ViewHandle,
  id: NodeId,
): { element: HTMLElement; refresh: (node: NodeRecord) => void } {
  const button = document.createElement("button");
  button.type = "button";
  button.addEventListener("click", () => {
    const node = model.reader.getNode(id);
    if (node)
      model.updateNode(id, { payload: withField(node, "on", !isOn(node)) });
    view.element.focus(); // give the keyboard back to the editor, for undo
  });
  return {
    element: button,
    refresh(node) {
      const on = isOn(node);
      button.textContent = on ? "On" : "Off";
      button.setAttribute("aria-pressed", String(on));
    },
  };
}

function levelControl(
  model: GraphModel,
  view: ViewHandle,
  id: NodeId,
): { element: HTMLElement; refresh: (node: NodeRecord) => void } {
  const label = document.createElement("label");
  const field = document.createElement("input");
  field.type = "number";
  field.min = "0";
  field.max = "100";
  field.step = "5";
  field.setAttribute("aria-label", "Level in percent");
  // `change` comes on Enter, on leaving the field and on each arrow step: one edit each.
  field.addEventListener("change", () => {
    const node = model.reader.getNode(id);
    const typed = Math.round(Number(field.value));
    if (!node || !Number.isFinite(typed)) return;
    const value = Math.min(100, Math.max(0, typed));
    field.value = String(value);
    if (value !== levelValue(node))
      model.updateNode(id, { payload: withField(node, "value", value) });
  });
  field.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === "Escape") view.element.focus();
  });
  label.append(field, " %");
  return {
    element: label,
    refresh(node) {
      const value = String(levelValue(node));
      if (field.value !== value) field.value = value;
    },
  };
}

/**
 * Keep one control on every Switch and Level node, following paste, delete, undo and
 * redo. Returns `update` (call it with new options) and `dispose`.
 */
export function attachNodeControls(
  model: GraphModel,
  view: ViewHandle,
  initial: ControlOptions,
): { update(options: ControlOptions): void; dispose(): void } {
  const controls = new Map<NodeId, Control>();
  let options = initial;

  const sync = () => {
    const seen = new Set<NodeId>();
    for (const node of model.reader.nodes()) {
      const make =
        node.type === SWITCH
          ? switchControl
          : node.type === LEVEL
            ? levelControl
            : undefined;
      if (!make) continue;
      seen.add(node.id);
      let control = controls.get(node.id);
      if (!control) {
        const { element, refresh } = make(model, view, node.id);
        // The wrapper reaches over the title bar into the body; it is made transparent to
        // the pointer in content.css, so only the button or field itself takes input.
        const wrapper = document.createElement("div");
        wrapper.className = "g-node-control";
        wrapper.append(element);
        const handle = view.overlay.attach(wrapper, {
          kind: "node",
          node: node.id,
          placement: "top-left",
          // Scale with the zoom, so the control stays inside the node's body.
          scale: true,
        });
        handle.setVisible(options.visible);
        control = { handle, refresh };
        controls.set(node.id, control);
      }
      control.refresh(node);
    }
    for (const [id, control] of controls) {
      if (seen.has(id)) continue;
      control.handle.dispose();
      controls.delete(id);
    }
  };
  sync();
  const offChange = model.on("change", sync);
  const offReset = model.on("reset", sync);

  return {
    update(next) {
      if (next.visible !== options.visible)
        for (const { handle } of controls.values())
          handle.setVisible(next.visible);
      options = next;
    },
    dispose() {
      offChange();
      offReset();
      for (const { handle } of controls.values()) handle.dispose();
      controls.clear();
    },
  };
}
