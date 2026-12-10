// The undo and redo stack. The buttons use useCommand (availability and run) and
// useHistory (the labels for their tooltips). The hooks give only the next undo and redo,
// so the list comes from the model's events, with the same code as the first demo.
import type { GraphModel } from "@paceholder/nodeeditor-js";
import { useCommand, useHistory } from "@paceholder/nodeeditor-js/react";
import { COMMAND_IDS } from "@paceholder/nodeeditor-js/view";
import { useEffect, useState } from "react";
import {
  followUndoStack,
  type UndoStack,
} from "../01-first-graph/undo-stack.js";

const EMPTY: UndoStack = { undo: [], redo: [], canUndo: false, canRedo: false };

function useUndoStack(model: GraphModel): UndoStack {
  const [stack, setStack] = useState(EMPTY);
  useEffect(() => followUndoStack(model, setStack), [model]);
  return stack;
}

export function UndoList(props: { readonly model: GraphModel }) {
  const stack = useUndoStack(props.model);
  const history = useHistory();
  const undo = useCommand(COMMAND_IDS.undo);
  const redo = useCommand(COMMAND_IDS.redo);
  const current = stack.undo.length - 1;
  return (
    <div className="g-part">
      <h3>Undo stack · useCommand, useHistory</h3>
      <div className="g-buttons">
        <button
          type="button"
          disabled={!undo.available}
          title={history.undoLabel}
          onClick={undo.run}
        >
          Undo
        </button>
        <button
          type="button"
          disabled={!redo.available}
          title={history.redoLabel}
          onClick={redo.run}
        >
          Redo
        </button>
      </div>
      <ol className="g-stack">
        <li
          className={current < 0 ? "g-current" : undefined}
          aria-current={current < 0 ? "step" : undefined}
        >
          Start: the graph as loaded
        </li>
        {stack.undo.map((text, i) => (
          <li
            // Entries are only appended and removed at the end, so the index is stable.
            // biome-ignore lint/suspicious/noArrayIndexKey: see above
            key={`u${i}`}
            className={i === current ? "g-current" : undefined}
            aria-current={i === current ? "step" : undefined}
          >
            {text}
          </li>
        ))}
        {stack.redo.map((text, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a list of plain lines
          <li key={`r${i}`} className="g-after">
            {text}
          </li>
        ))}
      </ol>
    </div>
  );
}
