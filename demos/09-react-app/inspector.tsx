// An inspector that edits: the selected node's title and value in a React form. It reads
// with useSelection and useNode, so a rename, a slider move or a drag on the canvas shows
// here at once; it writes with model.updateNode, one undo step per committed field.
import type { GraphModel, NodeId } from "@paceholder/nodeeditor-js";
import { useNode, useSelection } from "@paceholder/nodeeditor-js/react";
import { useState } from "react";
import { useDragValues } from "./drag-values.js";
import { CHANNEL_MAX } from "./mix.js";
import { nodeValue, withValue } from "./model.js";

export function Inspector(props: { readonly model: GraphModel }) {
  const { nodes, primary } = useSelection();
  return (
    <div className="g-part">
      <h3>Inspector · useSelection, useNode</h3>
      {primary?.kind === "node" ? (
        // A new key per node resets the drafts when the selection moves.
        <NodeForm key={primary.id} model={props.model} id={primary.id} />
      ) : (
        <p className="g-help">
          {nodes.length > 1 ? `${nodes.length} nodes selected; ` : ""}Select a
          node to edit it.
        </p>
      )}
    </div>
  );
}

/** A text or number field that keeps a draft while focused and commits on Enter or blur. */
function Field(props: {
  readonly label: string;
  readonly value: string;
  readonly type?: "text" | "number";
  readonly onCommit: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const commit = () => {
    if (draft !== undefined && draft !== props.value) props.onCommit(draft);
    setDraft(undefined);
  };
  return (
    <label className="g-field">
      <span>{props.label}</span>
      <input
        type={props.type ?? "text"}
        value={draft ?? props.value}
        onChange={(e) => setDraft(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(undefined);
        }}
      />
    </label>
  );
}

function NodeForm(props: { readonly model: GraphModel; readonly id: NodeId }) {
  const { model, id } = props;
  const node = useNode(id);
  // While its slider is dragged, the value follows the drag.
  const dragged = useDragValues().values.get(id);
  if (!node) return <p className="g-help">The node was deleted.</p>;
  return (
    <div className="g-form">
      <Field
        label="Title"
        value={node.title ?? ""}
        onCommit={(title) => model.updateNode(id, { title })}
      />
      {node.type === "value" && (
        <Field
          label="Value"
          type="number"
          value={String(dragged ?? nodeValue(node))}
          onCommit={(text) => {
            const value = Math.min(CHANNEL_MAX, Math.max(0, Number(text) || 0));
            model.updateNode(id, { payload: withValue(node, value) });
          }}
        />
      )}
      <p className="g-help">
        Position {Math.round(node.position.x)}, {Math.round(node.position.y)}
      </p>
    </div>
  );
}
