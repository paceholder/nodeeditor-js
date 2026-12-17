// Small panel controls. They are plain DOM and call back into the demo, which makes the
// library call itself; nothing here touches the editor.
import { appendKeysText } from "./page.js";

/** A checkbox with one line under it that says what it does. */
export function addCheckbox(
  parent: HTMLElement,
  label: string,
  explanation: string,
  initial: boolean,
  onChange: (on: boolean) => void,
): HTMLInputElement {
  const wrap = document.createElement("div");
  wrap.className = "g-setting";
  const line = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = initial;
  box.addEventListener("change", () => onChange(box.checked));
  line.append(box, ` ${label}`);
  const help = document.createElement("p");
  help.className = "g-help";
  appendKeysText(help, explanation);
  wrap.append(line, help);
  parent.append(wrap);
  return box;
}

/** A slider with its value beside it and one line under it that says what it does. */
export function addSlider(
  parent: HTMLElement,
  label: string,
  explanation: string,
  range: { readonly min: number; readonly max: number; readonly step: number },
  initial: number,
  format: (value: number) => string,
  onChange: (value: number) => void,
): HTMLInputElement {
  const wrap = document.createElement("div");
  wrap.className = "g-setting";
  const line = document.createElement("label");
  line.className = "g-slider";
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(range.min);
  input.max = String(range.max);
  input.step = String(range.step);
  input.value = String(initial);
  const shown = document.createElement("output");
  shown.textContent = format(initial);
  input.addEventListener("input", () => {
    shown.textContent = format(Number(input.value));
    onChange(Number(input.value));
  });
  line.append(label, input, shown);
  const help = document.createElement("p");
  help.className = "g-help";
  appendKeysText(help, explanation);
  wrap.append(line, help);
  parent.append(wrap);
  return input;
}

/** A row that holds buttons side by side. */
export function addButtonRow(parent: HTMLElement): HTMLElement {
  const row = document.createElement("div");
  row.className = "g-buttons";
  parent.append(row);
  return row;
}

export function addButton(
  parent: HTMLElement,
  label: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.addEventListener("click", onClick);
  parent.append(button);
  return button;
}

/**
 * One group of the legend strip: an optional heading, then items inline, each a term (a key,
 * a swatch) and what it means. Either part may be empty.
 */
export function addLegend(
  strip: HTMLElement,
  heading: string | undefined,
  items: readonly (readonly [what: string | Node, meaning: string])[],
): HTMLElement {
  const group = document.createElement("div");
  group.className = "g-legend";
  if (heading !== undefined) {
    const h = document.createElement("span");
    h.className = "g-legend-heading";
    h.textContent = heading;
    group.append(h);
  }
  for (const [what, meaning] of items) {
    const item = document.createElement("span");
    item.className = "g-legend-item";
    if (typeof what === "string") appendKeysText(item, what);
    else item.append(what);
    if (meaning !== "") {
      const text = document.createElement("span");
      text.className = "g-legend-meaning";
      appendKeysText(text, meaning);
      item.append(" ", text);
    }
    group.append(item);
  }
  strip.append(group);
  return group;
}

/** A legend term with a small round or square mark in front, like a port glyph. */
export function swatch(
  shape: "round" | "square",
  colour: string,
  text: string,
): HTMLElement {
  const term = document.createElement("span");
  const mark = document.createElement("span");
  mark.className = `g-swatch g-swatch-${shape}`;
  mark.style.background = colour;
  term.append(mark, text);
  return term;
}
