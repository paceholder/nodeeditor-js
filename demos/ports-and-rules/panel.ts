// Panel pieces of this demo: the table of what may connect and the log. Plain DOM; nothing
// here touches the editor.
import "./ports.css";

export interface PortTypeRow {
  /** The port type. */
  readonly key: string;
  /** How its ports are drawn and which way they point, for the row heading. */
  readonly side: string;
}

/**
 * A table of port types against port types. `allowed(a, b)` decides each cell; the demo
 * passes the default policy's rule (equal types), so the table and the editor agree.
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
