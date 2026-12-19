// Panel parts this demo needs beyond the shared controls: a slider and radio buttons, the
// backend's log and the saved document's JSON. Plain DOM; the demo makes the library calls.
import { appendKeysText } from "../shared/page.js";
import "./backend.css";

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
  line.className = "h-slider";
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

/** A part of the state section with its own heading. */
export function addPart(parent: HTMLElement, heading: string): HTMLElement {
  const part = document.createElement("div");
  part.className = "g-part";
  const h = document.createElement("h3");
  h.textContent = heading;
  part.append(h);
  parent.append(part);
  return part;
}

/** A newest-first log of what the backend received and answered; keeps the last `max` lines. */
export function createBackendLog(
  parent: HTMLElement,
  max = 40,
): (text: string, answer: string) => void {
  const list = document.createElement("ol");
  list.className = "g-stack h-log";
  const empty = document.createElement("p");
  empty.className = "g-empty";
  empty.textContent = "Nothing yet. Move a node or add one.";
  parent.append(list, empty);
  return (text, answer) => {
    empty.hidden = true;
    const item = document.createElement("li");
    if (answer === "refused") item.className = "h-refused";
    const result = document.createElement("span");
    result.className = "h-answer";
    result.textContent = `→ ${answer}`;
    item.append(text, " ", result);
    list.prepend(item);
    while (list.childElementCount > max) list.lastElementChild?.remove();
  };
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
  const wrap = document.createElement("div");
  wrap.className = "g-setting";
  const title = document.createElement("span");
  title.textContent = label;
  const row = document.createElement("div");
  row.className = "g-radios";
  for (const [value, text] of choices) {
    const line = document.createElement("label");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `h-${label.toLowerCase().replace(/\W+/g, "-")}`;
    input.checked = value === initial;
    input.addEventListener("change", () => {
      if (input.checked) onChange(value);
    });
    line.append(input, ` ${text}`);
    row.append(line);
  }
  const help = document.createElement("p");
  help.className = "g-help";
  appendKeysText(help, explanation);
  wrap.append(title, row, help);
  parent.append(wrap);
}

/** A line about the saved document, and its JSON in a small scrolling box. */
export function createJsonView(parent: HTMLElement): {
  show(text: string | undefined, note: string): void;
} {
  const note = document.createElement("p");
  note.className = "g-help";
  const pre = document.createElement("pre");
  pre.className = "h-json";
  pre.hidden = true;
  parent.append(note, pre);
  return {
    show(text, line) {
      note.textContent = line;
      pre.hidden = text === undefined;
      pre.textContent = text ?? "";
    },
  };
}
