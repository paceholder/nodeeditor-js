// Panel pieces of this demo: a slider setting, the table of what may connect, the log,
// and small pictures of the target badges for the legend. Plain DOM; nothing here touches
// the editor.
import { appendKeysText } from "../shared/page.js";
import "./ports.css";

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
  line.className = "p-slider";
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

export interface PortTypeRow {
  /** The type key. */
  readonly key: string;
  /** How its ports are drawn and which way they point, for the row heading. */
  readonly side: string;
}

/**
 * A table of port types against port types. `allowed(a, b)` decides each cell; the demo
 * passes the default policy's rule (equal type keys), so the table and the editor agree.
 */
export function rulesTable(
  rows: readonly PortTypeRow[],
  allowed: (from: string, to: string) => boolean,
): HTMLTableElement {
  const table = document.createElement("table");
  table.className = "p-rules";
  const head = table.createTHead().insertRow();
  head.append(document.createElement("th"));
  for (const to of rows) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = to.key;
    head.append(th);
  }
  const body = table.createTBody();
  for (const from of rows) {
    const row = body.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = `${from.key} ${from.side}`;
    row.append(th);
    for (const to of rows) {
      const ok = allowed(from.key, to.key);
      const cell = row.insertCell();
      cell.textContent = ok ? "yes" : "no";
      cell.className = ok ? "p-yes" : "p-no";
    }
  }
  return table;
}

/** A newest-first log that keeps the last `max` lines. */
export function createLog(
  parent: HTMLElement,
  max = 40,
): {
  add(kind: "refused" | "verdict", text: string): void;
} {
  const list = document.createElement("ol");
  list.className = "g-stack p-log";
  const empty = document.createElement("p");
  empty.className = "g-empty";
  empty.textContent = "Nothing yet. Drag a connection.";
  parent.append(list, empty);
  return {
    add(kind, text) {
      empty.hidden = true;
      const item = document.createElement("li");
      item.className = `p-${kind}`;
      const tag = document.createElement("span");
      tag.className = "p-tag";
      tag.textContent = kind === "refused" ? "refused" : "backend";
      item.append(tag, " ", text);
      list.prepend(item);
      while (list.childElementCount > max) list.lastElementChild?.remove();
    },
  };
}

/** The badge shapes the connect preview draws on a target port, for the legend. */
export type Badge =
  | "compatible"
  | "incompatible"
  | "occupied"
  | "pending"
  | "unavailable"
  | "choice";

const PATHS: Readonly<Record<Badge, string>> = {
  compatible: "M4.5 8.5 L7 11 L11.5 5.5",
  incompatible: "M5 5 L11 11 M11 5 L5 11",
  occupied: "M11 8 A3 3 0 1 1 5 8 A3 3 0 1 1 11 8",
  pending: "M5 4.5 H11 L5 11.5 H11 Z",
  unavailable: "M5 7.5 H11 V11.5 H5 Z M6 7.5 V6.5 A2 2 0 0 1 10 6.5 V7.5",
  choice: "M8 12 V8 L4.5 4.5 M8 8 L11.5 4.5",
};

/** The badge in the colour class the editor uses for that state. */
export function badge(state: Badge, text: string): HTMLElement {
  const term = document.createElement("span");
  term.className = `p-badge p-${state}`;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  const ring = document.createElementNS(ns, "circle");
  ring.setAttribute("cx", "8");
  ring.setAttribute("cy", "8");
  ring.setAttribute("r", "7.2");
  const shape = document.createElementNS(ns, "path");
  shape.setAttribute("d", PATHS[state]);
  svg.append(ring, shape);
  term.append(svg, text);
  return term;
}
