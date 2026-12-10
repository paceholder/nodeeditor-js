// The Settings section of the performance page: graph size, the gesture bitmap and the
// stress runs. Plain DOM that calls back into the page; the page makes the library calls.
import { addButton, addButtonRow, addCheckbox } from "../shared/controls.js";

export interface SettingsOptions {
  readonly sizes: readonly string[];
  readonly initialSize: string;
  /** Labels of the stress runs, in order. */
  readonly actions: readonly string[];
  onLoad(size: string, customNodes: number): void;
  onBitmap(on: boolean): void;
  onAction(index: number): void;
  onStop(): void;
}

export interface Settings {
  /** Disable the controls that must wait while a stress run is going. */
  setRunning(running: boolean): void;
}

const help = (text: string): HTMLElement => {
  const line = document.createElement("p");
  line.className = "g-help";
  line.textContent = text;
  return line;
};

export function addSettings(
  parent: HTMLElement,
  options: SettingsOptions,
): Settings {
  const size = document.createElement("select");
  size.setAttribute("aria-label", "Graph size");
  for (const name of options.sizes) size.append(new Option(name, name));
  size.append(new Option("Custom", "custom"));
  size.value = options.initialSize;
  const count = document.createElement("input");
  count.type = "number";
  count.min = "10";
  count.max = "50000";
  count.step = "1000";
  count.value = "20000";
  count.disabled = true;
  count.setAttribute("aria-label", "Custom node count");
  size.addEventListener("change", () => {
    count.disabled = size.value !== "custom";
  });
  const sizeRow = addButtonRow(parent);
  sizeRow.append(size, count);
  const load = addButton(sizeRow, "Load", () =>
    options.onLoad(
      size.value,
      Math.min(50_000, Math.max(10, Number(count.value) || 0)),
    ),
  );
  parent.append(
    help(
      "F-SMALL has 100 nodes, F-TYPICAL 1,000, F-LARGE 10,000; Custom up to 50,000.",
    ),
  );

  const bitmap = addCheckbox(
    parent,
    "Gesture bitmap",
    "While you pan or zoom, redraw the last frame scaled instead of painting every node, " +
      "then paint once when the view rests.",
    false,
    options.onBitmap,
  );

  const heading = document.createElement("h3");
  heading.textContent = "Stress runs";
  parent.append(heading);
  const actionRow = addButtonRow(parent);
  actionRow.classList.add("g-wrap");
  const actions = options.actions.map((label, i) =>
    addButton(actionRow, label, () => options.onAction(i)),
  );
  const stop = addButton(actionRow, "Stop", options.onStop);
  stop.disabled = true;
  parent.append(
    help(
      "Each run drives the view for a few seconds and adds one line under State.",
    ),
  );

  return {
    setRunning(running) {
      for (const control of [load, bitmap, size, ...actions])
        control.disabled = running;
      count.disabled = running || size.value !== "custom";
      stop.disabled = !running;
    },
  };
}
