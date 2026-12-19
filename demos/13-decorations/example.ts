// Demo 13: decorations. The app's decoration policy chooses what each node and wire shows
// (a status border, arrows at a wire's head, a mark on a free required input) from the
// entity and its neighbours; painters registered by key draw them after the node and wire
// painters.
import {
  createGeometryRegistry,
  type NodeId,
  type NodeStatus,
  type PortRecord,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";
import {
  arrowsAtHeads,
  COMMAND_IDS,
  createCardPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  type DecorationPolicy,
  defaultDecorations,
  mountView,
} from "@paceholder/nodeeditor-js/view";
import { addButton, addButtonRow, addCheckbox } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { createDecorationsGraph, LINK_SIDES, NODE_TYPES } from "./graph.js";

const REQUIRED = "required-input";

const isRequired = (port: PortRecord): boolean => {
  const s = port.signature;
  if (typeof s !== "object" || s === null || Array.isArray(s)) return false;
  return (s as { readonly [key: string]: unknown }).required === true;
};

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Decorations",
    dir: "13-decorations",
    description:
      "Marks the app chooses from the data: a status border, arrows where a wire points, " +
      "a ring around a required input left free.",
    tryThis: [
      "Connect the free aux input: its red ring goes away.",
      "Draw a wire from an output: the arrow appears once you are over an input.",
      "Set a status on the filter, then undo it.",
      "Zoom far out: the status borders stay.",
    ],
  });

  const { model, filter } = createDecorationsGraph();
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  const card = dataflow.card({
    sideOf: (port) => LINK_SIDES[port.label ?? ""] ?? "bottom",
  });
  for (const type of NODE_TYPES) {
    geometry.register(type, card);
    painters.nodes.register(type, createCardPainter());
  }
  for (const type of ["data", "link", "note"])
    painters.portGlyphs.replace(type, createPortGlyphPainter());

  // The app's own decoration: a ring around the port, in the error colour.
  painters.decorations.register(REQUIRED, {
    behavesLike: "port",
    reach: ({ px }) => 10 * px,
    paint(ctx, { place, scale }) {
      if (place.kind !== "point") return;
      ctx.beginPath();
      ctx.arc(place.start.x, place.start.y, 8 * scale.px, 0, Math.PI * 2);
      ctx.lineWidth = 2 * scale.px;
      ctx.strokeStyle = scale.theme.errorColor;
      ctx.stroke();
    },
  });

  // The policy reads two settings outside the model; a change calls invalidateDecorations.
  const show = { arrows: true, required: true };
  const decorations: DecorationPolicy = {
    node: (input) => [
      ...(defaultDecorations.node?.(input) ?? []),
      ...(show.required
        ? input.ports
            .filter(
              (p) =>
                isRequired(p) &&
                !input.connections.some((c) =>
                  c.ends.some((e) => e.port === p.id),
                ),
            )
            .map((p) => ({ key: REQUIRED, anchor: { port: p.id } }))
        : []),
    ],
    connection: (input) => (show.arrows ? arrowsAtHeads(input) : []),
  };

  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    decorations,
    initialFit: true,
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
    },
  });

  const settings = page.section("settings");
  const everything = (): string[] => [
    ...model.reader.nodes().map((n) => n.id),
    ...model.reader.connections().map((c) => c.id),
  ];
  addCheckbox(
    settings,
    "Arrows",
    "An arrow where each wire points.",
    true,
    (on) => {
      show.arrows = on;
      view.invalidateDecorations(everything());
    },
  );
  addCheckbox(
    settings,
    "Free required inputs",
    "A red ring around a required input with no wire.",
    true,
    (on) => {
      show.required = on;
      view.invalidateDecorations(everything());
    },
  );
  const row = addButtonRow(settings);
  const setStatus = (node: NodeId, status: NodeStatus | null) =>
    model.execute({ kind: "updateNode", node, status });
  addButton(row, "Filter: error", () => setStatus(filter, { level: "error" }));
  addButton(row, "Filter: warning", () =>
    setStatus(filter, { level: "warning" }),
  );
  addButton(row, "Filter: none", () => setStatus(filter, null));

  return () => {
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
