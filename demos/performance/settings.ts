// The Settings section of the performance page: graph size, the gesture bitmap and the
// stress runs. Plain DOM that calls back into the page; the page makes the library calls.
import { addButton, addButtonRow, addCheckbox } from "../shared/controls.js";

/** A ready-made graph size and its node count. */
export interface GraphSize {
  readonly name: string;
  readonly nodes: number;
}

export interface SettingsOptions {
  readonly sizes: readonly GraphSize[];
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
  for (const { name } of options.sizes) size.append(new Option(name, name));
  size.append(new Option("Custom", "custom"));
  size.value = options.initialSize;
  // The field shows the node count of the chosen size; only Custom's can be edited, and
  // the number typed there is kept while another size is chosen.
  const count = document.createElement("input");
  count.type = "number";
  count.min = "10";
  count.max = "50000";
  count.step = "1000";
  count.setAttribute("aria-label", "Node count");
  let customNodes = "50000";
  const preset = (): GraphSize | undefined =>
    options.sizes.find((s) => s.name === size.value);
  const showCount = (): void => {
    const chosen = preset();
    count.value = chosen ? String(chosen.nodes) : customNodes;
    count.disabled = chosen !== undefined;
  };
  count.addEventListener("input", () => {
    customNodes = count.value;
  });
  size.addEventListener("change", showCount);
  showCount();
  const sizeRow = addButtonRow(parent);
  sizeRow.append(size, count);
  const load = addButton(sizeRow, "Load", () =>
    options.onLoad(
      size.value,
      Math.min(50_000, Math.max(10, Number(count.value) || 0)),
    ),
  );

  const bitmap = addCheckbox(
    parent,
    "Gesture bitmap",
    "While you pan or zoom, scale the last frame; paint when it rests.",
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
    help("Each run takes a few seconds and adds a line under State."),
  );

  return {
    setRunning(running) {
      for (const control of [load, bitmap, size, ...actions])
        control.disabled = running;
      count.disabled = running || preset() !== undefined;
      stop.disabled = !running;
    },
  };
}
