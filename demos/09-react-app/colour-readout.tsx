// A React component inside the Colour node: for each input, the Value node wired to it and
// the value that arrives, then the mixed colour as a swatch with its hex and rgb text. It
// follows the model (wires connected, removed or moved, renames, undo and redo) and a
// slider's value while it is dragged.
import type { GraphModel, NodeId } from "@paceholder/nodeeditor-js";
import { NodeOverlay, useNode } from "@paceholder/nodeeditor-js/react";
import { useDragValues } from "./drag-values.js";
import {
  useArrivingValues,
  useNodesOfType,
  useWiredSources,
} from "./graph-hooks.js";
import { mixColour } from "./mix.js";
import { nodeValue } from "./model.js";

export function ColourReadouts(props: {
  readonly model: GraphModel;
  readonly scale: boolean;
  readonly color: string;
}) {
  const ids = useNodesOfType(props.model, "colour");
  return ids.map((id) => (
    <NodeOverlay key={id} node={id} placement="top-left" scale={props.scale}>
      <div className="g-node-readout" style={{ color: props.color }}>
        <Readout model={props.model} id={id} />
      </div>
    </NodeOverlay>
  ));
}

function Readout(props: { readonly model: GraphModel; readonly id: NodeId }) {
  const { model } = props;
  const inputs = useWiredSources(model, props.id);
  const sources = inputs.map((i) => i.source);
  const committed = useArrivingValues(model, sources, (id) =>
    nodeValue(model.reader.getNode(id)),
  );
  const drag = useDragValues().values;
  const [red = 0, green = 0, blue = 0] = committed.map((value, i) => {
    const source = sources[i];
    return (source === undefined ? undefined : drag.get(source)) ?? value;
  });
  const colour = mixColour(red, green, blue);
  return (
    <>
      {inputs.map((input) => (
        <InputRow key={input.label} source={input.source} />
      ))}
      <div className="g-readout-mix">
        <span className="g-readout-swatch" style={{ background: colour.hex }} />
        <span>
          {colour.hex}
          <br />
          {colour.rgb}
        </span>
      </div>
    </>
  );
}

/** One input: the wired node's title and value (useNode), or "not connected". */
function InputRow(props: { readonly source: NodeId | undefined }) {
  if (props.source === undefined) {
    return (
      <div className="g-readout-row g-readout-none">
        <span>not connected</span>
        <output>0</output>
      </div>
    );
  }
  return <WiredRow source={props.source} />;
}

function WiredRow(props: { readonly source: NodeId }) {
  const node = useNode(props.source);
  const dragged = useDragValues().values.get(props.source);
  return (
    <div className="g-readout-row">
      <span className="g-readout-title">{node?.title ?? "…"}</span>
      <output>{dragged ?? nodeValue(node)}</output>
    </div>
  );
}
