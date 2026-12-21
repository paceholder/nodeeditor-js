# Findings from the first consumer integration

A consumer is an application that embeds the library: it owns the document in a backend and
uses the library as its canvas. This file is the exchange with the first consumer. It holds the
current state only. Settled items are one line each, and the design itself is in the library docs.

The consumer runs version 0.9.1.

## Settled and shipped

| Topic | State |
| ----- | ----- |
| One gesture, one request | One gesture is one submission, which the consumer turns into one backend request. |
| Backend history | `history: "backend"` and pushed snapshots restore deleted entities under their stored IDs. A connection ID named by the client needs no ID map. A failed edit is rolled back, and the failure event carries the message. |
| Default capabilities | `capabilityDefaults`, for example `{ resize: false, create: false }`. The node type, the node record and `readOnly` win. |
| Icons | `drawAsset(ref, rect, tint?)`: `currentColor` in an SVG takes the tint (`iconTint`). One resolver over a store the app owns, kept stable and independent of snapshots, also serves the drop ghost. No view-level registry is needed. |
| Coordinates | The model is centre-based. A corner of the unrotated box is stable under rotation, so a consumer may store either. A move snaps the top-left of the displayed box. |
| Submission label | Built by the consumer from `decodeIntents`. `submission.origin` tells undo and redo apart. |
| Backends without revision tokens | The library re-applies pending edits over a push. For accepted edits keep a counter, and push a read only if the counter did not change while it ran. |
| Clipboard | Native `copy`, `cut` and `paste` run only commands that still have a key binding. A consumer takes over a command by registering its own under the built-in ID. `CommandContext.pointer` gives the paste point. |
| Drop from outside | The consumer owns the drag source. The library owns the ghost, the snap, the early rejection and the create intent: `view.dropTarget.update / release / cancel`, and the `"drop"` event with `{ payload, position, topLeft }`. The consumer creates the node with its normal create command. |
| Dash and first fit | `connectionDash` (or `--nodeeditor-connection-dash`) in world units. `initialFit` on an empty view fits once when the first nodes arrive. |
| Theming | Every token has a CSS property `--nodeeditor-<key>`. Code wins over CSS. The view follows class and theme-attribute changes on ancestors and the system scheme. The React prop `themeKey` rereads the properties after a theme change. Colours per connection kind stay in code (`typeOverrides`). |
| Selected connection | A plain outline in `selectionColor` under the normal line. This is the intended look. |
| Reconnect | The validator gets `replacing`, so it can ignore the wire being replaced. |
| Kind of a new wire | `kindOf: kindFromSharedType` in the default policy, plus one `typeOverrides` entry per kind. The wire being drawn takes its kind's colour once the pointer is on a port that gives a plan. |
| Detach cue | A solid ring, visible on dashed and transparent wires. |
| Marquee | Shift plus a rectangle starts a new selection. The primary modifier toggles, and Shift with it adds (0.8.0). |
| Minimap | The draggable kind is built (0.8.0): the whole document, with a frame that pans the main view. |
| View controls | `<ViewControls />` and `mountViewControls`. The consumer will try them before building a panel of its own. |
| Connect on node drop, docking | Declined for now. A wire drag is explicit, and a drop that connects can join ports by accident. Revisit when a user asks for it. |
| Selection from an outside tree, hover popover | Public API, no change needed: `view.selection.replace(keys)`, the `"selection"` and `"hover"` events, `view.overlay.attach`. |

## The port model (0.9.1)

The design is in `docs/concepts/ports-and-connections.md` and `docs/guides/dataflow.md` on `main`.
The consumer's position:

| Topic | Decision |
| ----- | -------- |
| Placement | A point in the body's bounding box plus an `orientation`, in degrees clockwise as seen on screen (0 right, 90 down). |
| Port description | One free JSON `signature`, typed and read by the consumer. |
| Matching | `compatible(a, b)` is symmetric. A node fact that matching needs is copied into each port's signature. A graph argument is postponed. |
| Wire ends | `ends`, a pair with no meaning in its order. |
| Direction | The policy `connectionDirection: dataflow.direction`, read with `model.directionOf(id)`. A signal wire runs from output to input in either stored order. A wire with no flow gets no direction. |
| Arrows | `decorations: { ...defaultDecorations, connection: arrowsAtHeads }`, which reads the direction policy. The old flag `arrowhead` is gone. No painter of the consumer's own. |
| Wire count | `limit` on each port: 1 for a signal input, unlimited for the rest. |
| Port order | Data, as the backend writes it. Filter `portsOf(node)` with the card's `sideOf` to get one side. |
| Snapping | `minAngle` 45 by default. |
| Port names | Unique within a node. The consumer must guarantee it, because its backend does not check yet. |
| Authority | The backend is the last judge of a wire. |

## Consumer findings on 0.9.1, with answers (2026-12-21)

1. **A load does not check `limit` or `compatible`.** A snapshot with two wires into a port with
   `limit: 1` loads with `ok: true`.
   *Answer:* by design. A pushed snapshot is trusted, as the authority rule above says. The
   library checks its shape, its references and its size limits, not the policy. The synced model
   guide will say so. An opt-in check that reports policy problems as diagnostics is noted as an
   idea, to build when a consumer needs it. Your plan of keeping stored and imported wires within
   each `limit` before the snapshot is built is the right one.
2. **`decorations` is a remount prop**, so a new object on each render remounts the editor.
   *Answer:* agreed, it is missing from the list of remount props in the React guide. It will be
   added. Keep the object in a memo, as you do.
3. **The duplicate port name rejection does not name the node.**
   *Answer:* on 0.9.1 a snapshot load gives, for example,
   `Ports p1 and p2 of node n1 share the name "a"`, with `path: "nodes[0].ports"` and
   `entities: [node, port, port]`. If you saw a message without the node, please send the call
   that gave it: it may come from another path, and we would fix that one.
4. **Signatures that change at run time.** A local change re-checks the port's wires, a pushed
   snapshot does not, so a later undo can be rejected.
   *Answer:* yes, that is the intended order: the backend decides, and an undo that the current
   signatures no longer allow is rejected with the usual result.

## Open

- **Consumer, done (2026-12-21):** a fresh wire drag works in a browser. The preview is dashed and
  routed at right angles, it snaps to a port on hover, and the host's refusals show their messages.
  One cosmetic point: the arrowhead on a wire that enters a bottom-side port is hidden by the port
  dot and the node label, so it is barely visible. The arrow on a side port reads well. Snapping
  feel at `minAngle` 45 and hold-to-connect are not judged yet.
- **Consumer:** decide what the backend does with stored wires that exceed a port's `limit`.
- **Consumer:** say if causality needs more than `signature.flow`, which covers signals only.
- **Library:** whether a look follows data (a style key in the document, a view function, or both)
  is open in the change `style-by-data`. It would also give an icon tint per node type.

New requests go on a new branch.
