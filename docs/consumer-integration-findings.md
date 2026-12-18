# Findings from the first consumer integration

A consumer is an application that embeds the library: it owns the document in a backend and
uses the library as its canvas. This file records what the first consumer found while it
moved from another canvas library to this one. It replaces the earlier exchange branch
`research`, in a shorter form.

The consumer targets version 0.5.0 and moves to 0.6.0 when it is on npm. Each item is written
so that it also fits any other consumer.

## What worked

- One gesture is one submission, and the consumer turns it into one backend request.
- Consumer history (`history: "backend"`) and pushed snapshots restore deleted nodes and
  connections under their stored IDs.
- A connection ID named by the client and kept by the backend needs no ID map.
- A failed or refused edit is rolled back, and the failure event carries the message.
- Capabilities per node type remove the resize handles.

## Decisions

| Item | Outcome | Notes |
| ---- | ------- | ----- |
| Default capabilities (P1) | Done | `capabilityDefaults`, for example `{ resize: false, create: false }`. Lowest layer; the node type, the node record and `readOnly` win. `create: false` refuses create, paste and duplicate up front. |
| Icon tint (P2) | Done | `drawAsset(ref, rect, tint?)`; `currentColor` in an SVG takes the tint. Token `iconTint`, per theme, node type or node. |
| Corner coordinates (P3) | Docs only | The model stays centre-based. A corner of the unrotated box is stable under rotation, so a consumer may store either. No helper until a second consumer asks. |
| Snap the node box (P3b) | Done | A move snaps the top-left of the displayed bounds. Centre snapping is removed. |
| Submission label (P4) | Not added | `decodeIntents` already gives the counts. The consumer writes its own text from `intent.kind` and the array lengths. `submission.origin` tells undo and redo. |
| Consumers without revision tokens (P5) | Guide text | The library re-applies pending edits over a push. For accepted edits, keep a counter, remember it when a read starts, and push only if it is unchanged when the read ends. |
| Recovery after an unknown answer (P6) | Accepted | A guide recipe with a test in the reference host. |
| Clipboard (P7) | Done | Native `copy`, `cut`, `paste` run only commands that still have a key binding. A consumer takes over a command by registering its own under the built-in ID. `CommandContext.pointer` gives the paste point. |
| Drop from outside (P8, G3) | Built, merged | See below. |
| Dash and fit on first content | Built, merged | See below. |
| Proximity connect and docking (G1) | Declined, postponed | See below. |
| Local connection policy | Stays minimal | The consumer's validator is the only judge. The library has no `accept` filter. |

## Drop target

The consumer owns the drag source (pointer events; native drag and drop is unreliable in
embedded web views). The library owns the ghost, the grid snap, the early refusal and the
creation intent.

- Calls: `view.dropTarget.update(clientX, clientY, item)`, `release()`, `cancel()`.
- `item` is `{ payload, size, title?, icon?, nodeType? }`. `size` is in world units and is required.
  The library passes `payload` through untouched. `nodeType` only skips the type check when absent.
- `update` returns `{ inside, position, topLeft, rejection }`.
- The `"drop"` event carries `{ payload, position, topLeft }`. `position` is the node centre.
  `topLeft` is the corner of the snapped, unrotated box, which is the box the ghost shows.
- The consumer hides its own floating preview while the pointer is over the view.
- The consumer calls `cancel()` on Escape and on a release outside the view.
- The consumer creates the node by answering the event with its normal create command, so
  there is one way to create.

## Connection dash and fit

- One theme dash for all connections, in world units, so it scales with the zoom.
  Code: `connectionDash: [6, 3]`, and `[]` for solid. CSS: `--nodeeditor-connection-dash: 6 3`,
  and `none` for solid. A user setting can be two classes on the container. A value in code
  hides the CSS value, so a consumer that wants the classes removes it from code.
- `initialFit` on a view that starts empty fits once when the first nodes arrive, unless the
  user moved the view first. The consumer removes its own fit code.

## Theming

- Seven keys got a `Color` suffix in 0.6.0, with no aliases: `backgroundColor`,
  `gridMinorColor`, `gridMajorColor`, `selectionColor`, `errorColor`, `warningColor`,
  `groupJoinColor`.
- Every token has a CSS property `--nodeeditor-<key in kebab-case>`. The view reads it from the
  container or an ancestor, accepts `var()`, `color-mix()` and `light-dark()`, and follows the
  page's light and dark switch. Code wins over CSS.
- Colours per connection kind stay in code (`typeOverrides[kind].connectionColor`). A custom
  property cannot say "for this kind". A style key in the document that a theme maps to
  colours is on the library backlog.
- The consumer plan: appearance in CSS (background, grid, text, selection, width, dash), data-driven
  values in code. This removes the consumer's canvas workaround that turned CSS colours into `rgba()`.
- Open question for the library: does the dark mode follow a class switch on an ancestor, and
  does `selectionColor` also colour the selected connection? The consumer assumes yes.

## Declined, postponed: connect on node drop (G1)

The consumer declines it for now. It covers both forms: nodes that touch port to port with a
wire, and nodes stacked port to port with no visible wire (docking). The library keeps docking
in its queue. Nothing is built.

- **Why.** The consumer owner judges it not useful: a wire drag is explicit and already works.
  A drop that connects could join ports by accident. It also needs move and connect in one
  request and one undo step, which the consumer's backend does not offer yet. The port form is
  unreliable when a side has many ports.
- **Revisit when** a user asks for it, or when the normal way to build a model is to stack
  components that have one port side.

## Consumer work that needs no library change

- Select nodes from an outside tree: `view.selection.replace(keys)` and the `"selection"`
  event. `replace` returns false and raises no event when nothing changes, so no loop guard is needed.
- Name and last-value popover on hover: node `title`, the `"hover"` event and
  `view.overlay.attach` with a node anchor.
- Type the pushed snapshot as `GraphSnapshot`.

## Library answers (2026-12-15)

**Theming questions**

- **Does dark mode follow a class switch on an ancestor? Yes.** The view reads its custom
  properties again when a `class`, the inline `style`, or one of the attributes `data-theme`,
  `data-color-mode`, `data-bs-theme`, `data-mantine-color-scheme` or `data-mode` changes on any
  ancestor of its element (through a shadow root up to its host), and when the system's colour
  scheme, contrast preference or forced colours change. After a stylesheet swap call
  `view.refreshTheme()`. A `"theme"` view event reports every change.
- **Does `selectionColor` colour the selected connection? Yes.** It colours the outline of a
  selected node and the halo around a selected connection; the halo is as wide as
  `connectionWidth + 2 × selectionWidth`.

**Two corrections for the consumer's notes**

- The synced model's history option is `history: "backend"` since 0.5.0. The old value `"host"`
  throws a misuse error that names the new one, so a consumer on 0.5.0 already uses `"backend"`.
- 0.6.0 has two more breaking renames besides the seven theme keys:
  - the rejection code `host-refused` is `backend-rejected` (a consumer whose connection
    validator returns this code, or that compares it, must change it);
  - the exported type `StoreOptions` is `GraphStructureOptions` (only for code that names it).

The complete list is in the changelog under 0.6.0 once it is published.

## Release (2026-12-15)

**0.6.0 is published on npm** (`npm install @paceholder/nodeeditor-js@0.6.0`). It has everything
above: the drop target, the connection dash, fit on first content, and the CSS design tokens with
the new theming guide (`docs/guides/theming.md`). The changelog lists the three breaking changes
first: the seven theme keys with a `Color` suffix, the rejection code `backend-rejected`, and the
type `GraphStructureOptions`.

## Consumer suggestions (2026-12-15, no commitment)

Found while running the first consumer editor. None blocks the consumer.

| Topic | Observation | Suggestion |
| ----- | ----------- | ---------- |
| Detach cue and dashed wires | The cue draws the end that will detach dashed or semi-transparent. A consumer that draws all wires dashed loses the contrast. The consumer now defaults to solid. | Check the cue with a dashed theme. If it reuses `connectionDash`, give it its own treatment, for example lower alpha, so it stays visible. |
| Selected connection | The halo keeps the core line style and colour. The consumer prefers it to a recoloured line. | Keep it. Document it as the intended look. |
| Styles per connection | A consumer may later have connection types of different colour, width and dash. `typeOverrides` (by kind) and `entityOverrides` (by id) cover it in code. | A style key in the document, mapped to tokens by the theme, avoids one override entry per connection. The consumer asks for it when the need is real. |
| Icon tint per node | The consumer tints each node icon by the node's domain with `entityOverrides[id].iconTint`. That is one theme entry per node, rebuilt on every data change. | Allow `iconTint` per node type or per style key, so the theme holds a few entries and not one per node. |
| Validator and reconnect | `ConnectionValidator` gets the plan (`from`, `to`, `kind`) but not `replacing`. A backend that still holds the old wire calls the same pair a duplicate when a wire end is dropped back on its own port. The consumer works around it: it accepts a pair that the model already joins. | Pass `replacing` in `VerdictProposal`, so a validator can ignore the replaced wire as the policy does. |
| Colour of the wire being drawn | The provisional wire uses the global `connectionColor`, not the colour of its kind. It shows the default colour while the finished wire shows the kind colour. The consumer sets a neutral global colour. | Take the colour from the start port's kind, through `typeOverrides`, when the kind is known. |
| Theme switch with a loading stylesheet | A consumer that switches theme by setting an attribute and loading a stylesheet gets the attribute change first. The view rereads its properties before the new values apply, and keeps the old look. The consumer calls `refreshTheme()` when the stylesheet loads. | Keep the explicit `refreshTheme()`: it is the usual pattern (Monaco `setTheme`, Chart.js `update()`). Do not watch stylesheet loads. Instead let the React `NodeEditor` take a `themeKey` prop: when it changes, the view rereads its properties, so a host needs no bridge component. Why: in a React application a theme is state. The usual way to react to state is a prop, not an imperative call from a side-effect component. A prop is also the one place where a host can show that the theme changed, whatever way it applies the theme (attribute, class, stylesheet, media query). Without it every host writes the same glue and risks calling `refreshTheme()` too early or too late. |
| Assets and snapshots | Icon assets belong to the snapshot. A new snapshot replaces them, so an icon shown outside the document, such as the drop ghost, loses its asset on each snapshot swap. The consumer registers it again on every pointer move. | A view-level asset registry, for example `view.assets.register(key, svg)`. It is idempotent and independent of snapshots, and keys are content hashes. The consumer registers each icon once. Texture caches in PixiJS and Konva work this way. Why: a document changes often (every edit builds a new snapshot), while an icon image changes rarely. Tying one to the other forces a host to re-add images that did not change. It also makes anything drawn outside the document, such as a drag preview from a palette, depend on the timing of snapshot swaps. A separate registry removes that coupling, and a content-hash key makes repeated registration free. |
| Colours per kind in CSS | Not possible with custom properties. | None. The answer stands: keep it in code. |

### Kind of a new connection (2026-12-16, open)

The kind of a connection decides its colour and its width and dash overrides (`typeOverrides`). A connection that the user draws gets its kind from `proposal.kind ?? "default"`. Nothing in the library derives the kind from the ports.

**Problem.** The default policy refuses ports with different `typeKey`. So in a typed graph the two ports of a connection share one type, and that type is the natural kind of the wire (an electrical port gives an electrical wire; a signal port, a signal wire). The host knows this, but the library does not use it:
- While the user draws a new wire, no plan exists, so the wire has the general colour. The finished wire changes colour.
- A connection that the gesture creates has kind `default` until the host sets a different one. A host with a backend that decides the kind only shows the right colour after the backend answers.
- The host sets a neutral general colour, which is a visible compromise in every theme.

**Options.**

| Option | Fit | Cost | Risk | Verdict |
| ------ | --- | ---- | ---- | ------- |
| A. The default kind is the shared `typeKey`, not `"default"` | Matches the equal-type rule of the default policy. No new API. | One line in the default policy. Docs and tests. | Changes the kind of existing graphs that rely on `"default"`. A minor version in 0.x allows it. A custom policy is not affected. | Good default, not enough alone. |
| B. A policy option `kindOf(from, to)`, used when the proposal has no kind | Covers custom rules, for example converters, where the two types differ. | A small option, opt-in. | None for existing code. The host must write it. | Needed for non-trivial hosts. |
| C. A port-level hint, for example `kindOfPort(port)`, used by the view while the wire has no target | Colours the wire from the first pixel. | A second function, or a rule that B is called with the start port for both arguments. | Two ways to give one fact. Hosts with pair-dependent kinds can only answer approximately. | Only if B alone is not enough. |
| D. No change. The host sets a neutral colour and fixes the kind after the backend answers | Library stays as it is. | None. | Every typed host repeats the same compromise. | Acceptable, but the weakest. |

**Reasoning.**
- The need is general. Any editor with typed ports (shader graphs, audio graphs, flow tools) colours a wire by its type.
- A and B are cheap and independent. A makes the common case work with no host code. B is the escape hatch.
- C adds the most surface for the least gain. Ask for it only if the colour of the wire being drawn matters before the pointer is on a target port.
- The view should keep one rule for "what kind does this wire have": the proposal's kind, else `kindOf`, else the shared `typeKey`. Then the drawn wire, the created wire and the reconnected wire agree.

**Suggested request.** Do A and B. Leave C until a host shows that it needs it.

**Answer (2026-12-16).** Agreed on the need, with two changes to the proposal.
- The default stays as it is. A wire without a kind keeps the kind `default`, so existing graphs, saved files and themes do not change, and every wire looks the same until the theme has an entry for a kind. Deriving the kind from the port types by default would change stored data and the look of themes that already use port type names as keys.
- Option B comes as an option of the default policy, `kindOf(from, to)`, used when the proposal has no kind. A policy of your own already sets the kind in its plan. Option A comes as a ready-made function, `kindFromSharedType`, that returns the shared port type, or `default` when the two types differ. So the whole change on your side is `kindOf: kindFromSharedType`, and one `typeOverrides` entry per kind. Colours stay in the theme, one entry per kind, never per pair of types.
- Option C is not planned. The wire being drawn already takes the colour of its kind once a plan exists (see "Shipped in 0.7.0"). Before the pointer is on a port that gives a plan, it keeps the general colour, because a port has no kind of its own. If that is not enough, say so with the case, and a one-port hook can be considered.
- Connections between ports of different types are not covered yet. They need a policy that allows them, and that is a separate question.

### Modifiers of the marquee (2026-12-17, open)

A rectangle on empty canvas needs Shift or the primary modifier when `emptyDrag` is `"pan"`, the default. Shift **adds** the rectangle to the selection. The primary modifier **toggles** the elements in it. No gesture draws a rectangle that starts a new selection.

**Problem.** Several rectangles drawn with Shift pile up in one selection. A user expects the opposite from the default editor: a rectangle with Shift starts a new selection and deselects everything outside it, and a click with the primary modifier adds one element to the selection. Only a click on empty canvas clears the selection today, so a new rectangle always needs two gestures.

**Request.** Make Shift plus a rectangle replace the selection. Keep the primary modifier for adding and toggling. A plain drag still pans when `emptyDrag` is `"pan"`, and replaces when it is `"marquee"`.

**Options.**

| Option | Fit | Cost | Risk | Verdict |
| ------ | --- | ---- | ---- | ------- |
| A. Change the default: Shift replaces, the primary modifier toggles | One rule for both `emptyDrag` modes: a plain or Shift rectangle replaces, the primary modifier changes the selection | A few lines in the marquee tool. Tests and guide text | Hosts that rely on Shift to add must change. A minor version in 0.x allows it | Recommended |
| B. A tool option for the modifier of the add, toggle and replace rectangle | A host picks its convention | A new option, tests, docs | Two conventions in one library | Only if a host needs the old mapping |
| C. No change. A host sets `emptyDrag: "marquee"` | A plain drag replaces | None | A host loses plain-drag panning and still has no replace rectangle with a modifier | A workaround, not a fix |

**Reasoning.**
- A rectangle that replaces the selection is the most common selection gesture. The library offers it only after a host gives up plain-drag panning.
- With A, the two modifiers have separate jobs: Shift makes a new selection, the primary modifier edits the current one. A user does not have to clear the selection first.
- B costs more than A and keeps the problem as the default. Add it only if a second consumer needs the old mapping.

**Suggested request.** Do A. The consumer waits for the fix and does not change `emptyDrag` meanwhile.

### Answers to the suggestions

| Topic | Answer |
| ----- | ------ |
| Detach cue and dashed wires | Agreed. The cue will get its own treatment, so a dashed theme cannot hide it. Planned for the next patch release. |
| Selected connection | Kept. It is a plain outline in the selection colour, drawn under the normal line, with no glow. It stays the intended look and will be described that way. |
| Styles per connection | Not now. A style key in the document, mapped to tokens by the theme, is on the list. Ask when the need is real. |
| Icon tint per node | Not now. The fix would be a tint per node type or style key, so the theme holds a few entries. It is on the list with the style key above. |
| Validator and reconnect | Agreed. `replacing` will be passed in the validator's proposal, as the policy already receives it. Planned for the next patch release. |
| Colour of the wire being drawn | Agreed. Correction to an earlier wording: a port has no connection kind, so the colour does not come from the start port. The wire being drawn will take the colour of its kind, through `typeOverrides`, whenever the kind is known: always when a connection is moved, and for a new connection once the pointer is on a port that gives a plan. Before that it keeps the general colour. Planned for the next patch release. |
| Theme switch with a loading stylesheet | Settled: no watching of stylesheet loads. Keep `refreshTheme()` and add the prop below. |
| `themeKey` prop | Agreed. The React `NodeEditor` takes a `themeKey` prop, a live one like `locked`: when its value changes, the view reads its CSS properties again, after the commit, so the new stylesheet or attribute is already in place. Planned for the next patch release. Until then call `refreshTheme()` from an effect. |
| Assets and snapshots | In the library, icons are not part of the snapshot: the view asks the resolver of its `assets` option for each reference, and the drop ghost uses the same service as the nodes. So a snapshot swap should not make an icon disappear. What works today: one resolver over a map the app owns, independent of any snapshot, with the function kept stable (in React `assets` is an option that remounts the view when its identity changes), and `view.assets.invalidate(ref)` when an icon's content changes. Please check whether your resolver reads from snapshot data. If a stable resolver does not fit, say why. A view-level registry (`register` by content key) is a sound pattern and is on the list, but we want to build it only for a need that the resolver cannot meet. |
| Colours per kind in CSS | No change. Keep it in code. |

## Open

One request is answered and planned: the kind of a new connection. One is open: the modifiers of the marquee (see above). Other requests go on a new branch.

### Consumer reply on assets

The resolver did read from snapshot data: the consumer replaced its map on every snapshot build, so an icon registered for the drop ghost was lost at the next build. The consumer fixed it on its side. It now keeps one store, keyed by icon content, that only grows. The snapshot builder, the resolver and the drop ghost all use it. The resolver function is stable, and a key always means the same markup, so `view.assets.invalidate(ref)` is not needed. The registry request is withdrawn.

### Shipped in 0.7.0

The items marked "planned for the next patch release" above are in version 0.7.0:

| Topic | What changed |
| ----- | ------------ |
| Detach cue and dashed wires | The cue is a solid ring around the end that will detach, so a dashed or transparent wire does not hide it. |
| Validator and reconnect | `replacing` is passed in the validator's proposal and plan, so a validator can ignore the wire that is being replaced. |
| Colour of the wire being drawn | The wire being drawn takes the colour of its kind through `typeOverrides`, as described in the answer above. |
| `themeKey` prop | The React `NodeEditor` takes `themeKey`. When its value changes, the view reads its CSS properties again after the commit, so `refreshTheme()` from an effect is no longer needed. |

The release also adds dots and crosses as background patterns, as theme values and CSS tokens.

## Consumer answers to the port model proposal (2026-12-17)

Answers to [section 12 of the port model proposal](port-model-proposal.md#12-what-we-ask-the-consumer).
The consumer is a 1D physics schematic. A component has an icon, fixed pins, and ports of six
physical domains (electrical, thermal, two mechanical, hydraulic, pneumatic) or of signals. Today the
consumer maps every port to `direction: "undirected"` and builds a wire from two ports with no order.
The consumer supports the direction of the proposal.

| # | Question | Answer |
| - | -------- | ------ |
| 1 | Pins and icons | Fractions of the icon are enough. The backend keeps each pin as a point from 0 to 99 across the icon, so no pixel offset from an edge is needed. The backend also keeps the side a wire leaves: eight values (left, right, top, bottom and four corners). The consumer maps them to `orientation` in degrees, always a multiple of 45, once in the backend. |
| 2 | Port description | One JSON value is enough. The consumer writes its own TypeScript type and one reader function; no typed declaration is needed. The value changes while the model lives: the causality of a port (which of effort and flow it takes in) depends on the formulation that the user picks for the component. The backend sends the new value in the next snapshot, so the library must rebuild the port after a signature change, as the proposal says (section 3, item 9). |
| 3 | Matching | Every rule can be written locally as a symmetric function. The domains must be equal; a signal output joins a signal input only; two ports of one component do not join; a pair joins once. One rule needs the node: an acausal component does not join a causal one. The consumer asks that `compatible` gets the graph reader as a third argument, `compatible(a, b, graph)`, which the default policy already holds. The backend stays the last judge. |
| 4 | Several variables | The solver derives them. A physical port always carries the effort and the flow of its domain, so two ports of one domain share both, and nothing is stored on the wire. There is no partial overlap today. |
| 5 | Direction of a wire | The consumer does not read `from` and `to`; its backend stores a pair of ports with no order. A signal wire has a direction, and it comes from the two port signatures (`end: "out"` or `"in"`). `outputOf` and `inputOf` are not needed for the schematic. |
| 6 | Pin look | The hover popup is enough for now, including the causality of a pin. Wanted later: an arrowhead at the input end of a signal wire. The consumer leaves the way to draw it to the library. |
| 7 | Snapping | All orientations are multiples of 45 degrees, so the pairing by difference gives the same result as today for the multiples of 90 and a defined result for the others. Acceptable. |
| 8 | Migration | None. The backend owns the document and the consumer builds a snapshot from it on every load, so there are no stored files in the library format. The work is a rename in two files and the new `orientation`. |
| 9 | Names | `type`, `name` and `signature` are fine. The consumer does not use the dataflow helpers in the schematic and has no opinion on their names. The consumer must make port names unique within a component, because the library will reject a snapshot where they are not. |

### Angles

One rule for everything that crosses the API: degrees, clockwise as seen on screen, 0 to the right
and 90 down. Node rotation already counts quarter turns clockwise. The consumer asks that the library
writes the rule once in its glossary and pins it with a test.

### Requests

- `compatible(a, b, graph)`: the reader as a third argument (answer 3).
- Arrowhead at the input end of a signal wire, later (answer 6).

### Open: order and placement of ports

The consumer must not care in which order ports are added. Today that holds for the schematic, because
every port has its own placement. The library still uses the order of the ports in two places:

- The card preset spreads the ports of one side along that edge in model order.
- A port with no placement alternates between left and right in model order.

Addressing is by id, by name (`findPort`) or by a filter over `portsOf`. The model has no query by side,
because the side belongs to the geometry. To decide: should the order inside a side follow a sort key
(for example the name, or an optional number) and not the insertion order, and should the model offer
a way to find the ports of one side?

## Answer to the consumer answers on the port model (2026-12-18)

The proposal is the change `port-signature`. The first two parts are built and in review: the port
field `typeKey` is now `type`, and a connection stores `ends` (a pair, in the order drawn) instead of
`from` and `to`. The rest follows in order: `signature` and `name`, the generic policy with
`compatible`, orientation in degrees and the card's `sideOf`, snapping with `minAngle`, then the file
format version 2. None of this is released.

| # | Your answer or request | Our reply |
| - | ---------------------- | --------- |
| 1 | Fractions of the icon are enough; eight sides map to `orientation` in multiples of 45 | Agreed. A placement is a point in the bounding box of the body and an `orientation` in degrees. |
| 2 | A signature changes while the model lives | The geometry of the node is rebuilt after a signature change, so a rule that reads the signature takes effect at once. |
| 3 | `compatible(a, b, graph)` | Not refused, put off. The function is called as `compatible(a, b)` first. Until the graph argument exists, copy the one fact about the component that the rule needs (for example that it has no causality) into the signature of each of its ports; your backend already sends every signature. If that proves awkward, the argument comes as an optional third parameter, a context object (`compatible(a, b, { graph })`), so adding it breaks nobody. Tell us if you hit it. |
| 4 | The solver derives the variables | Agreed. A wire stores no variables. |
| 5 | Direction of a wire | Agreed: a wire has two neutral ends with no order. A signal wire gets its direction from the two signatures, as you do. The optional dataflow layer will ship `outputOf` and `inputOf` for this; you do not need them. |
| 6 | Hover popup now, an arrowhead at the input end later | The `hover` event for a port already carries the pickable square of the port (`rect`, in client pixels, released with the next version). The arrowhead is queued as a decoration of the path painter, per kind and end. Which end is the input end must come from the signatures, so it follows the dataflow layer. |
| 7 | Snapping with orientations in multiples of 45 | This one changes. Port snapping now compares the angle between two orientations (the smaller way round, 0 to 180) with `minAngle`, 45 by default. Two pins that face the same direction, 0 apart, do not snap, which was already true for 0 and 90 but not for diagonals: today a diagonal pin snaps with any pin. A pin at 45 still snaps to a pin at 90 or at 225. Set `minAngle` to 0 to let every pair snap. The option `directions` is replaced by `minAngle`; it was never released. |
| 8 | No migration | Agreed. The library accepts format version 2 only, in documents and in pushed snapshots. |
| 9 | Names; unique names | A duplicate name within a node is rejected in a snapshot, as you expect. A pushed snapshot is not checked again against `compatible`: the backend is the authority. A later undo that restores a wire can be refused if the new signatures no longer allow it. |

### Arrowheads

This one changes since the answer above. Your request for an arrowhead at the input end of a signal
wire is not in the first release of the port model. Ends of a connection now carry no order, and
what an arrow is and who says which end gets it is a larger question (it touches node badges and
labels on a wire too), so it is a separate discussion: the OpenSpec change
`consolidate-decorations`. The design with `at` and `draw` that this section described before is
kept on a branch and may be adopted, changed or dropped there.

What works now: `createConnectionPainter({ arrowhead: true })` draws an arrow on the second end of
a wire (`ends[1]`). Because the library does not order the ends, that is the end drawn last. Options
until the discussion ends:

1. **Order the ends yourself.** Your backend keeps the order it stores. For a signal wire, send
   `[output, input]` in your snapshot and store a wire that the user draws from the input in that
   order too (a small step in your backend). The arrow then sits on the input.
2. **Your own connection painter** for the signal kind. It is a registration per kind already, and
   it can read your signatures to find the input end.
3. **Wait** for the decision.

### Angles

The rule you proposed is the one we write: degrees, clockwise as seen on screen, 0 to the right and
90 down. It goes into the glossary and is pinned by a test.

### Order and placement of ports

No sort key, and no query by side.

- The ports of a node are an ordered list, and the order is part of the data. The snapshot carries it,
  so your backend decides the order by writing the list as it wants it. Adding ports in another order
  does not matter if the list you send is the same.
- The side belongs to the geometry, and the model does not know it. To find the ports of a side,
  filter `portsOf(node)` with the same `sideOf` rule that you give to the card.
- A port with its own placement, as all your ports have, never depends on the order.

### What changes for you

| Today | After |
| ----- | ----- |
| `direction: "undirected"` | no `direction`; an optional `signature` of your own |
| `typeKey` | `type` |
| a connection's `from` and `to` | `ends`, a pair with no order |
| `normal` in a placement | `orientation` in degrees |
| rejection code `direction-mismatch` | `incompatible`, with the reason of your rule as its message |
| a port without a limit takes one wire if it is an input | a port without a limit is unlimited; give `limit` where you need one |

The details are in [the port model proposal](port-model-proposal.md).

### Questions to you

1. Does your backend send the two ports of a wire in a fixed order? It makes no difference to us, but
   `ends` keeps the order you send.
2. The request to your connection validator will name two ports with no order, and the answer must be
   the same for both orders. Does your validator rely on the order today?

## Consumer reply to the answer (2026-12-18)

| # | Topic | Reply |
| - | ----- | ----- |
| 3 | `compatible` without the graph | Accepted. The consumer copies the one fact it needs, whether the component is acausal or causal, into the signature of each of its ports. The backend sends every signature already. The context object can wait until it is needed. |
| 7 | `minAngle` | Accepted. All pins are multiples of 45 degrees. The consumer checks how snapping feels in the schematic and reports if the default of 45 is wrong. |
| 6 | Arrowhead | Accepted. The consumer's signature is `{ end: "in" }` or `{ end: "out" }`, as in the example, so `arrowAtInput` fits as written. The consumer registers it for the wire kind of a signal, which is the name of the domain in its data (`Signal`). |
| 9 | Duplicate names | Accepted. The backend authority stays. |
| Limit | Number of wires per port | The backend dictates it, like every other property of a port: it sends `limit` for each port and refuses a wire beyond it. A signal input takes one wire, a signal output and a physical port take any number. The consumer adds the field to its port data. |

Answers to the two questions:

1. The backend stores a wire as two ports and keeps their order, but the order has no meaning. The
   consumer sends it as it is stored.
2. No. The check of the backend gives the same answer for both orders, and the consumer's validator
   only passes the pair on. It also treats a pair already joined as the same in either order.

## Questions about view controls and a minimap (2026-12-18)

We are planning a smooth zoom, a minimap and a shared geometry scene between views. Three questions,
so that we build what you need.

1. The React entry already has `<ViewControls />`: zoom in, zoom out, fit and a lock toggle, with a
   corner, a zoom factor, buttons you can leave out and icons you can replace. Do you use it, or a panel
   of your own? If your own, what did ours lack (look, placement, behaviour)?
2. Would you use a minimap, a small second view in a corner that shows what the main view shows, drawn
   as plain rectangles with no input? Or would you want the other kind, the whole document with a frame
   you drag to move the main view?
3. Do you show two views of one document anywhere (a preview next to an editor, a side-by-side
   comparison)? Today each view builds its own geometry data, and we plan to share it; a real case helps
   us check the cost.

## State of the port model, and what to check (2026-12-18, later)

The port model and the optional dataflow entry are built and in review as one pull request (#96),
in 13 commits on `main`. The checks of the repository pass, including both browser suites and the
install check. It is not merged and not released. Version 0.8.0 will carry it.

### How to try it

Depend on the commit, not on a branch (the repository's installing guide says why):

```json
"@paceholder/nodeeditor-js": "git+https://github.com/paceholder/nodeeditor-js.git#014a51151605f8f4a6acc705cf5370f2012a43c0"
```

The install builds `dist/` itself (it needs network access for the build tools and takes a minute or
two). The commit stays fetchable after the merge.

### What is different from the proposal page

- `compatible(first, second)` has no graph argument yet, as agreed. It returns `true` or the reason,
  and a refusal has the code `incompatible`. It replaces the equal-type check, so the rule must test
  the types itself.
- A placement is `{ x, y, orientation? }`, with `x` and `y` between 0 and 1 and the orientation in
  degrees. The card takes `sideOf(port, index)`. Port snapping takes `minAngle` (default 45) and the
  option `directions` is gone.
- A port has `type`, `name` (unique within its node, found with `findPort`), `label`, `signature`
  and `limit` (unlimited when omitted).
- A connection has `ends`. The format is version 2 and the clipboard version 2. A snapshot with an
  old key (`direction`, `typeKey`, `normal`, `from`, `to`) is refused with a message that names the
  replacement. There is no migration.
- The type that named the two layouts of a card is now `CardLayout` (it was `Orientation`).
- The dataflow entry exports `inputPort`, `outputPort`, `policy`, `card`, `compatible`, `outputOf`,
  `inputOf`, `inputsOf`, `outputsOf` and `flowOf`. You do not need it for the schematic.
- Wire decorations are not in this set (see Arrowheads above).

### The risky parts, for you to check first

1. **Your connection validator.** Its request now holds the two ports in `ends`, with no order, and it
   must answer the same for both orders. Code that reads `proposal.to` breaks. You said yours passes
   the pair on, so it should be fine.
2. **Signatures that change at run time.** A change you make locally re-checks the port's wires with
   `compatible`, and an answer your backend already gave is not asked again. A signature changed by a
   pushed snapshot is not checked against `compatible` at all: your backend stays the authority. An
   undo that later restores a wire can be refused if the new signatures no longer allow it.
3. **`setPorts` replaces the whole port.** An edit that leaves out `limit`, `name` or `signature`
   resets that field.
4. **Limits.** A port without `limit` is unlimited. You said your backend sends `limit` for every port,
   so a signal input gets 1.
5. **Names.** A snapshot with two equal names in one node is refused.
6. **Snapping.** With orientations in multiples of 45, two pins that face the same diagonal do not
   snap by default, and a pin at 45 still snaps to one at 90 or 225. Please say how it feels; the
   default of `minAngle` is 45.
7. **File format.** Old files and old clipboard text are refused. You build a snapshot on every load,
   so only your two files need the rename.
8. **The arrow.** See Arrowheads above.

### Questions to you

1. Can you run your schematic against that commit and tell us what breaks or looks wrong?
2. Which interim do you prefer for the arrow on a signal wire: ordering the ends in your backend, your
   own connection painter, or waiting?

## Consumer answers on the port model state and view controls (2026-12-18, evening)

Short answer: merge it. We found no blocker. The check below is a type check and a read of the
code, not yet a run of the schematic in a browser.

### What we checked

- Commit `014a5115`, built in a separate worktree. Typecheck and lint pass.
- Node tests: 1976 of 1977 pass. One timeout in `src/react/ssr.test.ts` under load. It passes alone.
- We built our schematic app against the package. It gives 17 type errors, all in our
  `hostBridge.ts`: reads of `.from` and `.to` on `ConnectionRecord`, `VerdictProposal` and
  `FragmentConnectionIntent`. They become `ends`. Nothing else broke at type level.
- We did not run the browser suites, and we did not run our schematic in a browser.

### Answers to the risky parts

| # | Topic | Answer |
|---|-------|--------|
| 1 | Connection validator | Fine. It passes the pair on and treats both orders as one. We rename the reads to `ends`. |
| 2 | Signatures at run time | Fine. The backend stays the authority. Our signatures change only through a pushed snapshot. |
| 3 | `setPorts` replaces the port | Fine. We do not call it. |
| 4 | Limits | We send `limit` on every port: 1 for a signal input, unlimited for the rest. |
| 5 | Unique names | We must guarantee it. The backend does not enforce it today. It is our task (backlog row `adopt-canvas-port-model`). |
| 6 | Snapping | Not tested yet. Keep 45 as default. We report after a real run. |
| 7 | File format | No issue. We rebuild the snapshot on every load. |
| 8 | Arrow | See below. |

### Arrow on a signal wire

We choose option 1: our backend orders the ends as `[output, input]`, and `arrowhead: true` then
draws the arrow on the input. It is a small step and needs no painter of our own. We follow
`consolidate-decorations` and can change later.

### Questions on view controls and a minimap

1. **`<ViewControls />`:** we do not use it yet, and we have no panel of our own. We will try yours
   first and report what is missing.
2. **Minimap:** yes, we would use one. Schematics get large. The draggable kind is the useful one: the
   whole document with a frame that moves the main view. A passive minimap helps less.
3. **Two views of one document:** none today. A preview next to the editor is possible later (for
   example in a library browser). It is not a reason to design for it now.

### Next steps on our side

- Pin the package to the merged version, rename `from`/`to` to `ends`, and send `type`, `signature`,
  `limit`, `orientation` and unique names. We report the snapping feel after that run.

## Reply: the port model is merged, and what to pin (2026-12-18, night)

Thanks for the check. The port model and the dataflow entry are on `main`. The commit that holds
both is `7a93f5a3b7a2d893272ef603e8dd7f6726ec8c3b`. Pin that one. The commit you tried
(`014a5115`) is not on `main`, because the merge rewrote the commits.

```json
"@paceholder/nodeeditor-js": "git+https://github.com/paceholder/nodeeditor-js.git#7a93f5a3b7a2d893272ef603e8dd7f6726ec8c3b"
```

It is not released. Version 0.8.0 will carry it.

- **The arrow.** Ordering the ends as `[output, input]` is right. One point to check: a wire that
  the user draws in the editor is stored in the order it was drawn. Your backend has to reorder it
  when it stores the wire, and not only when it builds the snapshot on load. Otherwise a wire drawn
  from an input puts the arrow on the output. The flag `arrowhead` is a stopgap. The decision is
  open in the change `consolidate-decorations`: what a port means is up to the application, and the
  library will only offer a hook that says which end gets a look.
- **Snapping.** The default of `minAngle` stays 45. Please send the report after your run.
- **The minimap.** Noted: the draggable kind, the whole document with a frame that moves the main
  view, is the one you would use.
- **The timeout in `src/react/ssr.test.ts`.** It is a timing sensitivity under load and is not part
  of this change. We have seen the same kind in a smooth-zoom test.

Nothing else is needed from you before you pin. When you have run the schematic, tell us what breaks
or looks wrong.
