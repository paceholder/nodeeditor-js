# Notes

Findings about the public API, recorded while writing the demos as a library user. Each
entry says what was tried and what was missing. The library is not changed by this change;
each gap becomes a backlog item or its own change.

## Old findings, checked again

The old gallery (tag `pre-gallery-rebase2`) recorded these. Each was checked against today's
API before the new gallery was written.

Still true:

- Package name: the demos import `@paceholder/nodeeditor-js` and its subpaths. If the
  package is renamed, the aliases in `examples/gallery/vite.config.ts`,
  `tsconfig.examples.json` and `vitest.config.ts` (now also in the browser project, for the
  smoke test) and the import lines change together. The gallery is not in the published
  package: `files` lists only `dist`.
- Dash per connection kind: the theme tokens hold colour and width per kind
  (`typeOverrides` keyed by the kind) but no dash. A dash is still an option of
  `createConnectionPainter({ dash })`, so a dashed kind needs its own painter registration.
- `view.setTheme(patch, { replace: true })` starts from `DEFAULT_THEME`, so it also clears
  `entityOverrides` and `typeOverrides`; a switch between light and dark that keeps an
  override has to pass it again. Not wrong, only worth a sentence in the guide.
- Ports and size in one undo step: `setPorts` does not grow the node, and `setPorts` plus
  `resizeNode` are two commands and two history entries. There is still no command that
  takes a size with port edits and no way to group submissions into one entry; the way
  through public API is to plan `setPorts`, append a size `update` to the planned patch and
  `submit` it with a label, which asks the host to know the patch format.
- Relaxing one default rule: `createDefaultConnectionPolicy` takes only `selfLoops` and
  `parallel`. "Output type A may feed input type B" still means wrapping the policy and
  rebuilding its accepted plan; a compatibility table option would remove that.
- Reading host data: `Payload` is a recursive JSON union whose array member is readonly, and
  `Array.isArray` does not narrow a readonly array, so reading a field of a payload object
  needs a cast or a small guard.
- The connection validator receives `{ proposal, revision, signal }`, not the model's
  reader; to look at node data it needs the model through a closure over a variable that is
  assigned after `createGraphModel` returns.
- Live controls and undo: `submit` offers `history: "record"` or `"skip"` only, there is no
  way to merge consecutive edits into one entry, and a host control cannot show a preview in
  the pending layer (previews exist for tool gestures only). A slider still has to commit
  once on release.
- The document stores the viewport as `{ x, y, zoom }` while the view's viewport is
  `{ zoom, panX, panY }`, so a host maps the two by hand on save and load. A load replaces
  the document and clears the undo history.
- The card geometry does not size a node from its ports: `titleHeight` (28) and `rowPitch`
  (24) are options of `createCardGeometry`, not readable from the model or the registry, so
  a host that picks `defaultSize` repeats them.
- A control inside a node's body: an overlay anchored to a node is placed by one of nine
  placements (four edges, four corners, the centre); the corners and the centre keep the
  element inside the body, but there is still no placement by a rectangle inside the node
  and a custom painter cannot ask for one.

Fixed since: none. The overlay placements, the theme tokens, the default policy options,
the validator request, the document viewport and the card geometry options are the same as
on the old history. (`view.setToolPreview` is public, but it shows tool gestures such as
the marquee and move ghosts, not a host's payload edit, so the live-control entry stands.)

## New findings

- Light and dark: the view ships one theme, `DEFAULT_THEME`, which is dark. A page that
  follows the system's light setting writes its own light tokens (the gallery keeps them in
  `examples/gallery/shared/scheme.ts`, about a dozen values) and calls `view.setTheme` when
  the setting changes. A light preset next to the default would save every host that.
- The undo stack (demo 1): the model exposes only the top of each stack, `historyState()`
  with `undoLabel` and `redoLabel` and the same value in the "history" event; there is no
  way to read the whole undo or redo list. The demo rebuilds it from events
  (`examples/gallery/01-first-graph/undo-stack.ts`): a "change" carries its origin (a new
  edit, an undo or a redo) and the "history" event that follows in the same dispatch says the
  stack moved. That works but relies on the event order, and when entries are dropped (a
  refused undo, a load) the demo can only fall back to the one label the model confirms. A
  read-only `historyEntries()` (labels, oldest first, and the current position) would remove
  the guesswork.
- History labels are short and generic: a gesture's entry reads "Move", "Connect",
  "Duplicate", without what was moved or connected, so a host's undo list cannot say more
  without its own bookkeeping. The built-in tools do not let a host name their entries. The
  demo writes its own longer lines ("Move Output", "Connect Filter.out → Mixer.a", "Delete
  Filter and 2 connections") from the committed patch of each change
  (`examples/gallery/01-first-graph/describe-change.ts`): titles from the reader, and for
  deleted entities from the records the patch's removes carry. About 90 lines of host code
  for what a label hook on the gestures would give.
- Icon tint by default (demo 2): `DEFAULT_THEME` sets no `iconTint`, so an SVG drawn in
  `currentColor` comes out black, nearly invisible on the dark default background. Every
  host with monochrome icons picks a tint per light and dark scheme itself; the demo's
  "theme default" swatch is its own grey. A default tint that follows `textColor` would
  make `currentColor` icons work without a setting.
- Mirror axes and the model's fields (demo 2): the model stores quarter turns and one
  `mirrored` flag, applied as mirror then rotate. A top-to-bottom mirror, or a left-to-right
  mirror of a turned node, therefore also changes `rotation` (for example `R` then `M` reads
  270 degrees and mirrored). Correct, but a host that shows "rotation" to people has to
  explain it or convert it to the on-screen orientation.
- Connections (demo 3): routing, reconnecting and the empty-drop choice all change live
  through public API (`view.routes.replace` per kind, `view.setToolOptions({ reconnect })`),
  so nothing is remounted. Gaps:
  - "Every wire" means every kind: switching routing replaces the router of each kind the
    host knows by name. The registry's `defaultRouter` is fixed at creation, so the
    provisional wire of a connect or reconnect drag stays curved after the page switches to
    orthogonal. A `setDefault` (or a replaceable default) would make one switch cover
    unregistered kinds and the drag preview.
  - A route editor cannot be removed per kind (`register` and `replace` only), so "show
    route handles" is not a setting; the demo keeps the orthogonal editor on every kind and
    relies on a curved path having no segments.
  - The panel says how many segments a user pinned, not how many bends the wire has: the
    model stores pins, and the view does not expose a connection's routed path to a host.
  - Kind names and port type keys share one `typeOverrides` table, so a connection kind
    named like a port type would take that port's tokens too; the demo keeps the names apart.
- Ports and rules (demo 4), composite ports: the composite signatures spec describes
  sockets with several members, but no public type or option declares one yet (a port is
  direction, type key, limit, label and placement), so the demo has no composite port.
- Refusal reasons name IDs: the default policy says "Port p12 has no free attachment" or
  "Cannot connect input port p3 to input port p7". A host that shows the reason (the
  connect preview draws it next to the target) wraps the policy and rewrites the message
  per code with the port names (`examples/gallery/04-ports-and-rules/rules.ts`). Reasons in
  words by default, or a message hook, would save that.
- A host's own refusal: `RejectionCode` is a closed union, so a validator that refuses for
  its own reason borrows `capability-denied`, which the connect preview draws as a padlock
  ("unavailable"), not a cross. There is no host code and no way to pick the badge.
- Stale verdicts after a host rule changes: the verdict cache drops an answer only when a
  change touches the proposal's ports or nodes. When the host's own rule changes (the demo's
  "Refuse links into the Logger" box), cached answers stay; `model.verdicts` offers no
  `invalidate` or `reset` to a host. The demo touches the Logger (a subtitle update with
  `history: "skip"`) to make its verdicts stale.
- Growing a node with its ports needs resize permission: the size update appended to a
  `setPorts` patch is checked like a user resize, so the Logger's type has to allow resizing
  and the user gets a resize handle the demo does not want. A port edit that may change the
  size (or a size field on `setPorts`) would avoid it.
- No limit marker at rest: a port's limit is visible only while a connection is dragged
  (the ring badge on a full port). Nothing in the port glyph shows that an input takes one
  link; the demo states the limits in the panel.
- Seeding a graph with a validator is asynchronous: every connect needs a verdict first, so
  starting content is plan, `verifyConnections(missing)`, plan again, submit; the demo
  answers at once during seeding and guards against a dispose in between.
- Host controls inside nodes (demo 9): a React slider in a node commits once, on the
  native `change` event of the range input (the release, or one key press), with
  `model.updateNode`; while it is dragged the new value lives only in React state (shared
  through a small context, so the page's own React parts follow the drag), and the canvas
  painters and any other view see it at the release. This is the old
  "live controls and undo" finding again: there is no way to show a host control's edit in
  the pending layer or to merge consecutive submissions into one history entry.
- Overlay placement with `scale`: a scaled overlay grows from its top-left corner, so with
  the `"center"` placement the element drifts off centre as the zoom changes. Demo 9 pins
  the slider to the `"top-left"` placement and positions it inside the body with padding,
  which stays put at every zoom. A placement that scales about its own anchor, or an
  offset inside the body in world units, would be clearer.
- A NodeOverlay blocks moving the node under it: the view sets `pointer-events: auto`
  inline on every attached overlay element, so content laid over a node (the demo's slider
  row and colour readout) takes the press, and the node can no longer be selected or
  dragged there, its title bar included. `NodeOverlay` has no option for it, and the inline
  style can only be beaten with `!important`; the demo makes the wrapper and its content
  `pointer-events: none !important` and gives `auto` back to the slider input alone
  (`examples/gallery/shared/page.css`). A prop such as `passThrough`, or pointer-transparent
  wrappers by default with input only on real controls, would keep nodes draggable without
  the host knowing this.
- Node content (demo 5), a painter that adds to the card: no gap. A custom painter can
  call a `createCardPainter()` instance first and draw on top, and the card's `secondaryOf`
  option puts the Lamp's "on" or "off" in the title bar. The painter still repeats the
  title bar height (28) to find the body under it; a body rectangle in `NodePaintInput`
  would save that.
- Node content (demo 5), HTML controls and the level of detail: overlays are DOM and do not
  follow the level of detail the painters get as `detail`. The page hides its controls when
  zoomed out by asking `detailLevel(zoom, theme)` from `view/advanced` on every "viewport"
  event. An anchor option such as `minDetail: "full"` would hide an overlay with the
  painters' text.
- Node content (demo 5), the control's place in the body: the Switch's button and the
  Level's field use the `"top-left"` placement and CSS padding of 38 by 10 pixels to land
  under the title bar (the old "control inside a node's body" finding); with the
  `pointer-events: none !important` wrapper from demo 9 the title bar stays draggable.
- Groups (demo 6): every group gesture worked through public API (`groupNodes` for the
  seed, `model.setGroupLocked` and `model.setGroupPinned` for the settings, the
  `groups.dragMembership` tool option, `Mod+G` and `Mod+Shift+G` in the default keymap).
  Gaps:
  - A join or leave by drop is one history entry labelled "Move", the same as a plain move;
    nothing in the label or in a dedicated event says the node changed group. The panel's
    "Logger joined Processing" line is read from the committed patch, a node update whose
    `group` field changed (`examples/gallery/06-groups/membership.ts`).
  - Lock and pin entries read "Lock group" and "Pin group" without the group's title, the
    generic-labels finding again.
  - The frame's padlock and pin are drawn by the default frame painter and not exported as
    shapes or icons, so the legend redraws them as small SVGs by hand
    (`examples/gallery/06-groups/icons.ts`); they can drift if the painter changes.
- Two views of one model (demo 7): nothing extra is needed. Each view is a `mountView` on
  the same model with its own registries and theme; an edit in one shows in the other at
  once, undo works from either, and viewport and selection stay per view. Gaps:
  - Keys after a panel control: on a press the view takes focus only when the focused
    element is not a text field, and it counts every `INPUT` as one, radio buttons,
    checkboxes and sliders included. After a user picks a theme with a radio button, a
    click on the canvas leaves focus on the radio button, so `Cmd+Z` and `F` do nothing
    until the user clicks elsewhere. The demo calls `view.element.focus()` after each
    setting (as demos 1, 2 and 4 do). Treating only text-like inputs as text fields would
    remove that.
  - Port label font is not a theme token: the theme's `font` changes node titles, but port
    labels use `createPortGlyphPainter({ labelFont })`, fixed when the painter is made. A
    palette with its own font would leave port labels in the old one unless the host also
    replaces the glyph painter, so the demo's palettes change colours and widths only.
- Host and saving (demo 8), read-only nodes at run time: `capabilityDefaults` is copied
  once when the model is made, and the `readOnly` option has no setter, so neither can back
  a "Read-only nodes" switch without building a new model. The demo uses the host layer
  instead, a `capabilityPolicy` whose `decide` reads the page's flag on every edit. That
  works, but a host that reads "capability defaults" in the docs will look for a setter
  first.
- Placeholders are not repainted (demo 8): a delegated creation starts and settles without
  a model change, so the view does not repaint its interaction layer and the dashed box of
  a pending creation shows only at the next unrelated repaint. The demo calls
  `view.interaction.invalidate()` itself whenever its host takes up or answers a request.
  The view could listen for the snapshot model's creations, or the model could raise an
  event for them.
- A node's position is the centre of its body: `createNode` at the clicked point puts the
  node's centre there, and a placeholder painter must subtract half the type's size. The
  record and snapshot types say only "World units", so the demo first placed new nodes
  half a node off and drew placeholders at the wrong corner.
- Answering delegated creation is a lot of host code (demo 8): for each intent (create,
  paste, duplicate) the host names nodes, ports and connections, maps fragment keys to its
  names, copies records for a duplicate, and pushes a whole next snapshot
  (`examples/gallery/08-host-and-saving/fake-host.ts`, about 150 lines of it). A helper that
  turns an intent and a naming function into the snapshot additions would let a host only
  decide and name.
