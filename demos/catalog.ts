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
    dir: "01-first-graph",
    title: "First graph",
    summary:
      "Node types with typed ports; pan, zoom, select, move, connect, copy and paste, the " +
      "keyboard shortcuts, a context menu and grid snapping, with the undo stack beside it.",
    load: () => import("./01-first-graph/example.js"),
  },
  {
    dir: "02-icons-and-symbols",
    title: "Icons and symbols",
    summary:
      "Image-symbol nodes from SVG and raster pictures, one SVG in several tints, and " +
      "rotating and mirroring a symbol with its ports.",
    load: () => import("./02-icons-and-symbols/example.js"),
  },
  {
    dir: "03-connections",
    title: "Connections",
    summary:
      "Curved and orthogonal routing, dragging the segments of a wire, moving a wire's " +
      "end to another port, and connection kinds with their own line styles.",
    load: () => import("./03-connections/example.js"),
  },
  {
    dir: "04-ports-and-rules",
    title: "Ports and rules",
    summary:
      "Typed ports with a signature, dynamic ports, port limits, refusals with a reason, an " +
      "asynchronous backend validator and a choice of connection kind.",
    load: () => import("./04-ports-and-rules/example.js"),
  },
  {
    dir: "05-node-content",
    title: "Node content",
    summary:
      "A custom canvas painter that draws inside the body, and plain HTML controls " +
      "anchored to nodes that follow them and edit their data, one undo step per edit.",
    load: () => import("./05-node-content/example.js"),
  },
  {
    dir: "06-groups",
    title: "Groups",
    summary:
      "Named frames around nodes: group and ungroup with the keyboard, drag a whole " +
      "group, drop a node in, hold Ctrl or Cmd to take one out, rename, lock and pin.",
    load: () => import("./06-groups/example.js"),
  },
  {
    dir: "07-themes-and-views",
    title: "Design tokens and themes",
    summary:
      "A theme as CSS custom properties on a view's container, a background pattern, and " +
      "a tinted SVG icon, on two views of one model.",
    load: () => import("./07-themes-and-views/example.js"),
  },
  {
    dir: "08-backend-and-saving",
    title: "Backend and saving",
    summary:
      "A backend that owns the document: it decides what a new node is, answers duplicates, " +
      "locks the view, makes nodes read-only, and saves and loads the graph as JSON.",
    load: () => import("./08-backend-and-saving/example.js"),
  },
  {
    dir: "09-react-app",
    title: "React app",
    summary:
      "What React adds: a React slider inside nodes, and an inspector form that edits node " +
      "data both ways, one undo step per edit.",
    load: () => import("./09-react-app/example.js"),
  },
  {
    dir: "10-performance",
    title: "Performance",
    summary:
      "A generated graph of up to 50,000 nodes, with live frame times, paint counters and " +
      "stress runs.",
    load: () => import("./10-performance/example.js"),
  },
  {
    dir: "11-snapping",
    title: "Snapping",
    summary:
      "Drag engineering symbols so their ports line up and pipes run straight, or put " +
      "one port on another.",
    load: () => import("./11-snapping/example.js"),
  },
  {
    dir: "12-minimap",
    title: "Minimap and controls",
    summary:
      "A small picture of what the view shows, corner to corner, and a panel to zoom, fit " +
      "and lock, each placed in any corner.",
    load: () => import("./12-minimap/example.js"),
  },
  {
    dir: "13-decorations",
    title: "Decorations",
    summary:
      "Marks the app chooses from the data: status borders, arrows where wires point, and a " +
      "ring around a required input left free.",
    load: () => import("./13-decorations/example.js"),
  },
];
