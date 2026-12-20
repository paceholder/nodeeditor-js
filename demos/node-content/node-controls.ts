// Plain HTML controls inside nodes: a toggle button on every Switch and a slider on
// every Level. Each is one element attached to the view's overlay with a node anchor, so
// the view moves it with the node while it is dragged, panned and zoomed. An edit is one
// `model.updateNode` call: one undo step.
import type { GraphModel, NodeId, NodeRecord } from "@paceholder/nodeeditor-js";
import type { OverlayHandle, ViewHandle } from "@paceholder/nodeeditor-js/view";
import { isOn, LEVEL, levelValue, SWITCH, withField } from "./model.js";

export interface ControlOptions {
  /** Shown at all (the view also hides them when zoomed out). */
  readonly visible: boolean;
}

/**
 * A Level's value while its slider is dragged, before the edit is made (`undefined` when it
 * ends), so the page can show it at once and still make one undo step per drag.
 */
export type OnDraft = (id: NodeId, value: number | undefined) => void;

interface Control {
  readonly handle: OverlayHandle;
  /** Show the node's current payload. */
  readonly refresh: (node: NodeRecord) => void;
}

function switchControl(
  model: GraphModel,
  view: ViewHandle,
  id: NodeId,
  _onDraft: OnDraft,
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
  onDraft: OnDraft,
): { element: HTMLElement; refresh: (node: NodeRecord) => void } {
  const label = document.createElement("label");
  const slider = document.createElement("input");
  slider.type = "range";
  slider.className = "g-range";
  slider.min = "0";
  slider.max = "100";
  slider.step = "5";
  slider.setAttribute("aria-label", "Level in percent");
  const readout = document.createElement("output");
  const show = (value: string) => {
    readout.textContent = `${value} %`;
    slider.style.setProperty("--g-slider-at", `${value}%`);
  };
  // `input` follows the drag; `change` comes once, on release or a key press: one edit.
  slider.addEventListener("input", () => {
    show(slider.value);
    onDraft(id, Number(slider.value));
  });
  slider.addEventListener("change", () => {
    const node = model.reader.getNode(id);
    const value = Number(slider.value);
    onDraft(id, undefined);
    if (node && value !== levelValue(node))
      model.updateNode(id, { payload: withField(node, "value", value) });
    view.element.focus(); // give the keyboard back to the editor, for undo
  });
  label.append(slider, readout);
  return {
    element: label,
    refresh(node) {
      const value = String(levelValue(node));
      if (slider.value !== value) slider.value = value;
      show(value);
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
  onDraft: OnDraft = () => {},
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
        const { element, refresh } = make(model, view, node.id, onDraft);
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
