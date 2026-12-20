// React components inside nodes: every Value node gets a slider, placed over its body by
// NodeOverlay, so it stays attached while the node is dragged and the view pans or zooms.
import type { GraphModel, NodeId } from "@paceholder/nodeeditor-js";
import { NodeOverlay, useNode } from "@paceholder/nodeeditor-js/react";
import { type CSSProperties, useEffect, useRef } from "react";
import { useDragValues } from "./drag-values.js";
import { useNodesOfType } from "./graph-hooks.js";
import { CHANNEL_MAX } from "./mix.js";
import { nodeAccent, nodeValue, withValue } from "./model.js";

export function ValueSliders(props: {
  readonly model: GraphModel;
  /** Text colour, to match the editor's theme rather than the page's. */
  readonly color: string;
}) {
  const ids = useNodesOfType(props.model, "value");
  // Pinned to the body's top-left corner, the origin a scaled overlay grows from, so the
  // slider keeps its place in the node at every zoom; its padding clears the title bar.
  return ids.map((id) => (
    <NodeOverlay key={id} node={id} placement="top-left" scale>
      <div className="g-node-slider" style={{ color: props.color }}>
        <ValueSlider model={props.model} id={id} />
      </div>
    </NodeOverlay>
  ));
}

/**
 * The slider shows a draft while it is dragged and commits once, on the native `change`
 * event (the release, or one key press), so a drag is one undo step. Until then the value
 * is shared through drag-values.tsx, so the Colour node and the inspector follow it.
 */
function ValueSlider(props: {
  readonly model: GraphModel;
  readonly id: NodeId;
}) {
  const { model, id } = props;
  const node = useNode(id);
  const value = nodeValue(node);
  const drag = useDragValues();
  const draft = drag.values.get(id);
  const setDraft = drag.set;
  const input = useRef<HTMLInputElement>(null);

  // React's onChange fires on every step; the native change event fires on commit.
  useEffect(() => {
    const element = input.current;
    if (!element) return;
    const commit = () => {
      const next = Number(element.value);
      const current = model.reader.getNode(id);
      if (current && next !== nodeValue(current)) {
        model.updateNode(id, { payload: withValue(current, next) });
      }
      setDraft(id, undefined);
    };
    element.addEventListener("change", commit);
    return () => element.removeEventListener("change", commit);
  }, [model, id, setDraft]);

  const shown = draft ?? value;
  return (
    <>
      <input
        ref={input}
        type="range"
        className="g-range"
        min={0}
        max={CHANNEL_MAX}
        style={sliderStyle(nodeAccent(node), shown)}
        value={shown}
        aria-label={`${node?.title ?? "Value"} value`}
        onChange={(e) => setDraft(id, Number(e.currentTarget.value))}
      />
      <output>{shown}</output>
    </>
  );
}

/** The page draws the track: the filled part in the node's colour, up to the value. */
function sliderStyle(accent: string | undefined, value: number): CSSProperties {
  return {
    ...(accent === undefined ? {} : { "--g-slider-fill": accent }),
    "--g-slider-at": `${(value / CHANNEL_MAX) * 100}%`,
  } as CSSProperties;
}
