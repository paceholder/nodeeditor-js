// The undo and redo stack as a list, for the panel's State section.
//
// The model tells the app only the label of the next undo and the next redo
// (`historyState()` and the "history" event). The full list is rebuilt here from the
// model's events: a "change" says where an edit came from (a new edit, an undo or a redo)
// and the "history" event that follows it in the same dispatch says how the stack moved.
// Each entry keeps the model's label, to compare with the model, and a longer line made
// from the change's patch (describe-change.ts), to show.
import type { ChangeEvent, GraphModel } from "@paceholder/nodeeditor-js";
import { describeChange } from "./describe-change.js";

export interface UndoStack {
  /** Undo entries, oldest first; the last one is the current position. */
  readonly undo: readonly string[];
  /** Redo entries, the next redo first. */
  readonly redo: readonly string[];
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

/** Follow the model's history; `onUpdate` runs now and after every change of the stack. */
export function followUndoStack(
  model: GraphModel,
  onUpdate: (stack: UndoStack) => void,
): () => void {
  interface Entry {
    readonly label: string;
    readonly text: string;
  }
  let undo: Entry[] = [];
  let redo: Entry[] = [];
  // Set by a change and cleared after its dispatch: an edit made with `history: "skip"`
  // raises no history event, so it must not leak into a later one.
  let change: ChangeEvent | undefined;
  const confirmed = (label: string | undefined): Entry => ({
    label: label ?? "Edit",
    text: label ?? "Edit",
  });

  const publish = () => {
    const state = model.historyState();
    onUpdate({
      undo: undo.map((e) => e.text),
      redo: redo.map((e) => e.text),
      canUndo: state.canUndo,
      canRedo: state.canRedo,
    });
  };

  const offChange = model.on("change", (event) => {
    change = event;
    queueMicrotask(() => {
      change = undefined;
    });
  });

  const offHistory = model.on("history", (state) => {
    const origin = change?.origin;
    if (change && origin === "local") {
      const label = state.undoLabel ?? "Edit";
      undo = [
        ...undo,
        { label, text: describeChange(label, change.patch, model.reader) },
      ];
      redo = [];
    } else if (origin === "undo") {
      const moved = undo.at(-1);
      undo = undo.slice(0, -1);
      if (moved !== undefined) redo = [moved, ...redo];
    } else if (origin === "redo") {
      const moved = redo[0];
      redo = redo.slice(1);
      if (moved !== undefined) undo = [...undo, moved];
    }
    change = undefined;
    // Agree with what the model says. A load clears the history and a refused undo drops
    // the entries under it; when the tops disagree, keep only what the model confirms.
    if (!state.canUndo) undo = [];
    else if (undo.at(-1)?.label !== state.undoLabel)
      undo = [confirmed(state.undoLabel)];
    if (!state.canRedo) redo = [];
    else if (redo[0]?.label !== state.redoLabel)
      redo = [confirmed(state.redoLabel)];
    publish();
  });

  publish();
  return () => {
    offChange();
    offHistory();
  };
}

/** Draw the stack into `list`: a start row, the undo entries, then the redo entries greyed. */
export function renderUndoStack(list: HTMLElement, stack: UndoStack): void {
  const rows: HTMLElement[] = [];
  const row = (text: string, className?: string) => {
    const item = document.createElement("li");
    item.textContent = text;
    if (className) item.className = className;
    rows.push(item);
  };
  row(
    "Start: the graph as loaded",
    stack.undo.length === 0 ? "g-current" : undefined,
  );
  stack.undo.forEach((label, i) => {
    row(label, i === stack.undo.length - 1 ? "g-current" : undefined);
  });
  for (const label of stack.redo) row(label, "g-after");
  list.replaceChildren(...rows);
  list.querySelector(".g-current")?.setAttribute("aria-current", "step");
}
