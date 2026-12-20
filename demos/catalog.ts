// The demos, in reading order. The index page shows `title` and `summary` and links
// `dir`; the smoke test calls `load` and mounts each one.
export interface DemoModule {
  /** Build the whole demo page into `root`; the returned function undoes it. */
  mount(root: HTMLElement): () => void;
}

export interface DemoInfo {
  /** The demo's folder, which holds its index.html. */
  readonly dir: string;
  readonly title: string;
  readonly summary: string;
  readonly load: () => Promise<DemoModule>;
}

export const DEMOS: readonly DemoInfo[] = [
  {
    dir: "first-graph",
    title: "First graph",
    summary:
      "Node types with typed ports; pan, zoom, select, move, connect, copy and paste, the " +
      "keyboard shortcuts, a context menu and grid snapping, with the undo stack beside it.",
    load: () => import("./first-graph/example.js"),
  },
  {
    dir: "ports-and-rules",
    title: "Ports and rules",
    summary:
      "Typed ports with a signature, dynamic ports, port limits, refusals with a reason, an " +
      "asynchronous backend validator and a choice of connection kind.",
    load: () => import("./ports-and-rules/example.js"),
  },
  {
    dir: "connections",
    title: "Connections",
    summary:
      "Curved and orthogonal routing, dragging the segments of a wire, moving a wire's " +
      "end to another port, and connection kinds with their own line styles.",
    load: () => import("./connections/example.js"),
  },
  {
    dir: "node-content",
    title: "Node content",
    summary:
      "A custom canvas painter that draws inside the body, and plain HTML controls " +
      "anchored to nodes that follow them and edit their data, one undo step per edit.",
    load: () => import("./node-content/example.js"),
  },
  {
    dir: "icons-and-symbols",
    title: "Icons and symbols",
    summary:
      "Image-symbol nodes from SVG and raster pictures, one SVG in several tints, and " +
      "rotating and mirroring a symbol with its ports.",
    load: () => import("./icons-and-symbols/example.js"),
  },
  {
    dir: "custom-ports",
    title: "Custom ports",
    summary:
      "Water, power, heat and signal ports with a shape and colour each, the same on every " +
      "node, empty while free and solid once connected.",
    load: () => import("./custom-ports/example.js"),
  },
  {
    dir: "decorations",
    title: "Decorations",
    summary:
      "Marks the app chooses from the data: status borders, arrows where wires point, and a " +
      "ring around a required input left free.",
    load: () => import("./decorations/example.js"),
  },
  {
    dir: "groups",
    title: "Groups",
    summary:
      "Named frames around nodes: group and ungroup with the keyboard, drag a whole " +
      "group, drop a node in, hold Ctrl or Cmd to take one out, rename, lock and pin.",
    load: () => import("./groups/example.js"),
  },
  {
    dir: "snapping",
    title: "Snapping",
    summary:
      "Drag engineering symbols so their ports line up and pipes run straight, or hold " +
      "two ports together to connect them.",
    load: () => import("./snapping/example.js"),
  },
  {
    dir: "minimap",
    title: "Minimap and controls",
    summary:
      "A small picture of what the view shows, corner to corner, and a panel to zoom, fit " +
      "and lock, each placed in any corner.",
    load: () => import("./minimap/example.js"),
  },
  {
    dir: "themes",
    title: "Design tokens and themes",
    summary:
      "A theme as CSS custom properties on the view's container, a background pattern, and " +
      "a tinted SVG icon; the view shows what it read.",
    load: () => import("./themes/example.js"),
  },
  {
    dir: "two-views",
    title: "Two views of one model",
    summary:
      "One model in two views: an edit in one shows in the other, each keeps its own " +
      "viewport and selection, and undo is shared.",
    load: () => import("./two-views/example.js"),
  },
  {
    dir: "backend-and-saving",
    title: "Backend and saving",
    summary:
      "A backend that owns the document: it decides what a new node is, answers duplicates, " +
      "locks the view, makes nodes read-only, and saves and loads the graph as JSON.",
    load: () => import("./backend-and-saving/example.js"),
  },
  {
    dir: "react-app",
    title: "React app",
    summary:
      "What React adds: a React slider inside nodes, and an inspector form that edits node " +
      "data both ways, one undo step per edit.",
    load: () => import("./react-app/example.js"),
  },
  {
    dir: "performance",
    title: "Performance",
    summary:
      "A generated graph of up to 50,000 nodes, with live frame times, paint counters and " +
      "stress runs.",
    load: () => import("./performance/example.js"),
  },
];
