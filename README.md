# @paceholder/nodeeditor-js

> **Alpha.** This is a 0.x version and the API is subject to change: names and options can
> break between minor versions, without a compatibility layer. Changes are listed in the
> [changelog](https://github.com/paceholder/nodeeditor-js/blob/main/CHANGELOG.md).

A general-purpose node editor library for JavaScript and TypeScript, inspired by the
C++/Qt library QtNodes: a headless graph model with patches and undo, a Canvas2D view, and
React bindings.

[![The editor: SVG and PNG symbols, canvas-painted content and HTML controls in one graph](https://raw.githubusercontent.com/paceholder/nodeeditor-js/main/docs/images/editor.png)](https://paceholder.github.io/nodeeditor-js/)

[![The dark theme: groups, typed ports, orthogonal wires and a dotted background](https://raw.githubusercontent.com/paceholder/nodeeditor-js/main/docs/images/editor-dark.png)](https://paceholder.github.io/nodeeditor-js/)

# Demo Gallery

Try it in the browser in the [demo gallery](https://paceholder.github.io/nodeeditor-js/),
which is built from `main`.

# Features

- **Headless core**: graph model with stable IDs, ports and connections, patches and
  history, commands with policy checks, snapshots, geometry and a spatial index. Runs in
  Node, no DOM.
- **Canvas view**: Canvas2D rendering, pan and zoom, selection, moving, connecting,
  resizing, orthogonal routing with segment editing, overlays, and an image-symbol node
  preset with rotate and mirror.
- **React bindings**: a mount component, a provider and hooks. React 19 is an optional
  peer dependency.

ESM only, Node 20+, evergreen browsers. TypeScript needs `moduleResolution` set to
`bundler`, `node16` or `nodenext` in `tsconfig.json` to find the entry points' types.

```bash
npm install @paceholder/nodeeditor-js
```

## Model and view

```ts
import { createGeometryRegistry, createGraphModel } from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";
import {
  createCardPainter,
  createPainterRegistries,
  mountView,
} from "@paceholder/nodeeditor-js/view";

// An output joins an input of the same type; an input takes one wire.
const model = createGraphModel({ connectionPolicy: dataflow.policy() });
model.registry.register({
  type: "step",
  label: "Step",
  defaultSize: { width: 140, height: 70 },
  ports: () => [
    dataflow.inputPort("flow", { label: "in" }),
    dataflow.outputPort("flow", { label: "out" }),
  ],
});
model.createNode("step", { x: 0, y: 0 }, { title: "First" });
model.createNode("step", { x: 240, y: 0 }, { title: "Second" });

const geometry = createGeometryRegistry();
geometry.register("step", dataflow.card()); // inputs left, outputs right
const painters = createPainterRegistries();
painters.nodes.register("step", createCardPainter());

// The container needs a size, for example a block with a height.
const container = document.getElementById("editor") as HTMLElement;
const view = mountView(container, { model, geometry, painters, initialFit: true });

// Later: view.dispose();
```

The model belongs to your application: edits go through it (`model.createNode`,
`model.connect`, `model.undo`, ...) and the view only shows it. The `dataflow` entry is
optional: it gives ports the meaning input and output. Without it, ports have no direction:
the default rule joins ports of equal type, and your app may give its own.

## React

```tsx
import { createGraphModel } from "@paceholder/nodeeditor-js";
import {
  EditorProvider,
  NodeEditor,
  ViewControls,
  useSelection,
} from "@paceholder/nodeeditor-js/react";
import { useState } from "react";

function Selected() {
  const { nodes } = useSelection();
  return <p>{nodes.length} selected</p>;
}

export function App() {
  // The model holds the document: keep it in state, not in useMemo.
  const [model] = useState(() => createGraphModel());
  return (
    <EditorProvider>
      <div style={{ height: 600, position: "relative" }}>
        <NodeEditor model={model} initialFit style={{ position: "absolute", inset: 0 }}>
          <ViewControls />
        </NodeEditor>
      </div>
      <Selected />
    </EditorProvider>
  );
}
```

The React entry is marked `"use client"` and is safe to import and server-render; the
canvas is created after mount in the browser.

## Performance

Frames per second (fps) on a 60 Hz display: the lowest of pan, zoom, drag and pan with an
HTML field over every node in view. "60+" means the display rate is held.

| Nodes | Connections | Closeup, fps | Mid zoom, fps | Full graph, fps | JS heap, MB | Start-up, s |
| ----: | ----------: | -----------: | ------------: | --------------: | ----------: | ----------: |
|    1k |          2k |          60+ |           60+ |             60+ |           9 |        0.05 |
|   10k |         20k |          60+ |           60+ |             60+ |          61 |        0.34 |
|   20k |         40k |          60+ |           60+ |           20-30 |         118 |        0.83 |

Closeup shows about 120 nodes, mid zoom several hundred, full graph all of them. Indicative
numbers, not a lab measurement: one short run in headless Chrome 159 on a MacBook Pro
(Apple M1 Pro, 16 GB). The benchmark is the scale sweep in `npm run bench:browser`.

## Documentation

- [Reading order](https://github.com/paceholder/nodeeditor-js/blob/main/docs/index.md): where to start,
  and the [glossary](https://github.com/paceholder/nodeeditor-js/blob/main/docs/glossary.md).
- [Architecture](https://github.com/paceholder/nodeeditor-js/blob/main/docs/concepts/architecture.md):
  how the library is put together and why.
- [Using the model](https://github.com/paceholder/nodeeditor-js/blob/main/docs/guides/using-the-model.md)
  and [the core model](https://github.com/paceholder/nodeeditor-js/blob/main/docs/guides/core-model.md).
- [Rendering in the browser](https://github.com/paceholder/nodeeditor-js/blob/main/docs/guides/view.md)
  and [interaction](https://github.com/paceholder/nodeeditor-js/blob/main/docs/reference/interaction.md).
- [Using the editor from React](https://github.com/paceholder/nodeeditor-js/blob/main/docs/guides/react.md).
- [Groups](https://github.com/paceholder/nodeeditor-js/blob/main/docs/guides/groups.md) and
  [models kept in sync with a backend](https://github.com/paceholder/nodeeditor-js/blob/main/docs/guides/synced-model.md).
- [Installing in an application](https://github.com/paceholder/nodeeditor-js/blob/main/docs/guides/installing.md),
  including git-tag installs.
- [Geometry](https://github.com/paceholder/nodeeditor-js/blob/main/docs/reference/geometry.md) and
  [the snapshot format](https://github.com/paceholder/nodeeditor-js/blob/main/docs/reference/format.md).
- [Contributing](https://github.com/paceholder/nodeeditor-js/blob/main/CONTRIBUTING.md) and
  [security policy](https://github.com/paceholder/nodeeditor-js/blob/main/SECURITY.md).

Runnable demos live in the repository in `demos` (`npm run demo`), with a React page in
`demos/react-app`.

## License

MIT
