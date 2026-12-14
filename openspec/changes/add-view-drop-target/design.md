# Design

## Context

See the proposal for why. What exists today:

- `view.clientToWorld` turns a client position into world coordinates, and `view.setToolPreview`
  and the interaction layer draw previews that never reach the model.
- A node move snaps the top-left of the displayed bounds with the tool option `gridStep`.
- Creation goes through the create command. With delegated creation the backend answers and a
  placeholder shows meanwhile; a model-wide switch (`capabilityDefaults.create`) and a per-type
  `creatable` flag decide whether creating is allowed, and the command reports why not.
- `initialFit` fits once when the container is first measurable, even when the model is still
  empty, so a document that arrives later is not fitted.
- The theme resolves style tokens in three layers: default, override by type or connection kind,
  override by entity ID. Connection colour and width are already resolved this way.

## Goals / Non-Goals

**Goals:**
- One drop path that reuses the create command, so there is no second way to create a node.
- A ghost that matches where the node would land, including grid snapping.
- Dash pattern and fit-on-first-content that fit the existing token and fit rules.

**Non-Goals:**
- The drag source: pointer events or native drag and drop stay in the app's code.
- Creating the node inside the library: the library never reads the payload.
- Auto-pan at the edge of the view during an outside drag.
- Touch-specific behaviour beyond what the app feeds into `update`.
- Joining ports when a node is dropped near others: that is the docking change.

## Decisions

1. **`release` raises a view event, not a model command.** The event `"drop"` carries
   `{ payload, position }`. The app answers with the create command. Alternative: the view
   submits the create itself from a node description in the item. That would force the library
   to know how an app turns its payload into a node type and ports, and would give creation two
   entry points. The event keeps one.
2. **The item is `{ payload, size, title?, icon?, nodeType? }`.** `icon` is an asset reference
   (the key the node painter resolves) with an optional tint. The view reads `size`, `title`
   and `icon` for the ghost and `nodeType` for the early refusal check; `payload` passes through
   untouched. Without `nodeType` the refusal check covers only the lock and a model that cannot be edited. The ghost
   draws the icon like the image-symbol painter does, in the tint, with the title below.
3. **Position is the node's centre, and the top-left corner comes with it.** The centre is the
   position convention of the create command. The ghost is snapped by its top-left corner (the
   rule for node moves) and the centre is derived from that, so the node lands exactly where
   the ghost was. A backend that keeps corner positions can take the reported corner; the
   library adds no setting for it.
4. **`update` returns a small result** (`inside`, `position`, `rejection`), so the app can
   switch its own drag cursor without waiting for a frame.
5. **The ghost lives in the interaction layer** and repaints that layer only, like the move
   ghosts. It is drawn in the refused state with the same cue that other refused previews use.
6. **A drop target is per view.** Two views of one model each have their own.
7. **Dash is a style token, not a connection field.** `connectionDash` joins `connectionColor`
   and `connectionWidth` in the style tokens, so it follows their override layers: the default
   covers all connections, and a per-kind or per-connection override comes at no cost. The
   connection painter sets the line dash from it; the preview and error decorations keep their
   own fixed dashes. The pattern is always in world units and scales with the zoom, also when
   the line width is in screen pixels. An app switches dashes off with an empty pattern.
8. **Fit on first content** listens to the model's change stream while the pending initial fit
   is unresolved and the model is empty. The first change that leaves nodes in the model fits
   once; a pan or a zoom before that cancels the pending fit. Alternative: ask apps to call fit
   themselves after loading. That is what they do now, and it is the reason for the change.

## Risks / Trade-offs

- A ghost drawn from `size` can differ from the node the app then creates. The app owns that
  match; the library cannot know it.
- `nodeType` is optional, so refusal for a type that is not creatable may only show on the
  create command. The drop event is raised either way; the create command still refuses it.
- Fit on first content changes behaviour for apps that mount on an empty model with
  `initialFit` and load the document later: they now get a fit that used to be a no-op. That is
  the intent, and anyone who does not want it simply does not set `initialFit`.
- A pattern with an odd count of numbers is accepted and repeated by the canvas, as the
  platform does; only non-finite or negative numbers are ignored.
