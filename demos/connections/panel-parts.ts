// Panel parts this demo needs beyond the shared controls: a group of radio buttons with
// its line of explanation, and a short line sample for the legend. Plain DOM; the demo
// makes the library calls.
import { appendKeysText } from "../shared/page.js";

/** Radio buttons in a row under a label, with one line under them that says what they do. */
export function addRadios<T extends string>(
  parent: HTMLElement,
  label: string,
  explanation: string,
  choices: readonly (readonly [value: T, text: string])[],
  initial: T,
  onChange: (value: T) => void,
): HTMLInputElement[] {
  const wrap = document.createElement("div");
  wrap.className = "g-setting";
  const title = document.createElement("span");
  title.textContent = label;
  const row = document.createElement("div");
  row.className = "g-radios";
  const name = `g-${label.toLowerCase().replace(/\W+/g, "-")}`;
  const inputs = choices.map(([value, text]) => {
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
    return input;
  });
  const help = document.createElement("p");
  help.className = "g-help";
  appendKeysText(help, explanation);
  wrap.append(title, row, help);
  parent.append(wrap);
  return inputs;
}

/** A legend term: a short horizontal line drawn like a wire of one kind, then its name. */
export function lineSample(
  colour: string,
  width: number,
  dash: readonly [number, number] | undefined,
  text: string,
): HTMLElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", "28");
  svg.setAttribute("height", "10");
  svg.setAttribute("aria-hidden", "true");
  svg.style.marginRight = "6px";
  svg.style.verticalAlign = "-1px";
  const line = document.createElementNS(ns, "line");
  line.setAttribute("x1", "2");
  line.setAttribute("y1", "5");
  line.setAttribute("x2", "26");
  line.setAttribute("y2", "5");
  line.setAttribute("stroke", colour);
  line.setAttribute("stroke-width", String(width));
  // Like the connection painter: round caps, and a dash scaled by the line width.
  line.setAttribute("stroke-linecap", "round");
  if (dash)
    line.setAttribute(
      "stroke-dasharray",
      `${dash[0] * width} ${dash[1] * width}`,
    );
  svg.append(line);
  const term = document.createElement("span");
  term.append(svg, text);
  return term;
}
