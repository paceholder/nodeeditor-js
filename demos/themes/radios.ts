// A group of radio buttons for the settings. Plain DOM; the demo makes the library calls.
import { appendKeysText } from "../shared/page.js";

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
