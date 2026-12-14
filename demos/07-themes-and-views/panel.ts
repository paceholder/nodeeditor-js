// Page pieces of this demo: the editor area split in two panes with a caption each, and
// a group of radio buttons for the settings. Plain DOM; the demo makes the library calls.
import { appendKeysText } from "../shared/page.js";
import "./views.css";

export interface Pane {
  /** Mount a view into this element; it has a size. */
  readonly host: HTMLElement;
  /** The small label over the view's top-left corner. */
  readonly caption: HTMLElement;
}

/** Split `editor` into two panes, side by side (stacked on a narrow screen). */
export function splitEditor(editor: HTMLElement): readonly [Pane, Pane] {
  const split = document.createElement("div");
  split.className = "t-split";
  const pane = (): Pane => {
    const box = document.createElement("div");
    box.className = "t-pane";
    const host = document.createElement("div");
    host.className = "t-host";
    const caption = document.createElement("div");
    caption.className = "t-caption";
    box.append(host, caption);
    split.append(box);
    return { host, caption };
  };
  const panes = [pane(), pane()] as const;
  editor.append(split);
  return panes;
}

function setting(
  parent: HTMLElement,
  explanation: string,
  ...parts: Node[]
): void {
  const wrap = document.createElement("div");
  wrap.className = "g-setting";
  const help = document.createElement("p");
  help.className = "g-help";
  appendKeysText(help, explanation);
  wrap.append(...parts, help);
  parent.append(wrap);
}

/** Radio buttons in a row under a label, with one line under them that says what they do. */
export function addRadios<T extends string>(
  parent: HTMLElement,
  label: string,
  explanation: string,
  choices: readonly (readonly [value: T, text: string])[],
  initial: T,
  onChange: (value: T) => void,
): void {
  const title = document.createElement("span");
  title.textContent = label;
  const row = document.createElement("div");
  row.className = "g-radios g-wrap";
  const name = `t-${label.toLowerCase().replace(/\W+/g, "-")}`;
  for (const [value, text] of choices) {
    const line = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.checked = value === initial;
    input.addEventListener("change", () => {
      if (input.checked) onChange(value);
    });
    line.append(input, ` ${text}`);
    row.append(line);
  }
  setting(parent, explanation, title, row);
}

/** A colour input with one line under it that says what it does. */
export function addColor(
  parent: HTMLElement,
  label: string,
  explanation: string,
  initial: string,
  onInput: (value: string) => void,
): void {
  const title = document.createElement("span");
  title.textContent = label;
  const input = document.createElement("input");
  input.type = "color";
  input.value = initial;
  input.addEventListener("input", () => onInput(input.value));
  setting(parent, explanation, title, input);
}
