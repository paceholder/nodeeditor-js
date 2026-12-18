# Design

## Context

The minimap draws from the view's own geometry scene on its own canvas inside a box in a corner. It has no viewport of its own: `mirrorViewport` scales the main view's zoom and pan by the box's width over the view's width, the box takes the main view's shape, the layer paints the overview level with an empty view state, and the box has `pointer-events: none`. The scene layer of the main view and the minimap layer are separate frame-scheduler layers, so each is painted only when it is dirty. See proposal.md for why the picture is replaced.

Two facts from the measurement of the first change matter here: at 50,000 nodes one overview paint of every node costs about 70 ms, and the geometry scene is shared, so the minimap builds no data of its own.

## Goals / Non-Goals

**Goals:**
- The same minimap (same option, handle, placement, theme, React prop) showing the whole document and a frame, and letting a person move the main view by dragging the frame.
- No second index, no second set of bounds; no repaint of the nodes when only the frame moves.
- Input only on the minimap and only a change of the viewport.

**Non-Goals:**
- Wheel zoom, a resizable frame, selection or hover in the picture.
- Keyboard use of the minimap: the main view already pans and zooms from the keyboard, so the minimap stays hidden from assistive technology as before.
- A lower repaint rate for very large graphs (backlog).

## Decisions

### D1: Replace the picture, keep the feature
The minimap keeps its option, handle (`placement`, `setPlacement`, `visible`, `setVisible`, `setOptions`), placement, inset, width, theme, shared scene and React prop. Only what it draws and what it accepts changes: the picture is the fitted document with a frame, and the box takes pointer input. There is no mode and no switch, so nothing has to say which of two behaviours applies. Alternative: keep the same-area picture as a mode. Rejected: it adds nothing the main view does not show, the one consumer who answered did not want it, and two modes double the spec, the tests and the input rules.

### D2: The box keeps the main view's shape
The box is `width` by `width × (main height / main width)`, as before. A box whose shape follows the document would resize every time a node is added or the document is edited, and would move the corner content around. A fixed shape also keeps the frame's proportions equal to the box's, so a main view that shows the whole fitted area makes the frame fill the box. The price is empty bands in the box when the document's shape differs from the view's; that is what other editors show too.

### D3: The fitted area is the document united with the main view's area
The picture shows the rectangle that holds both the bounds of everything in the scene and the world area the main view shows, plus a margin (a fixed fraction of the box, named constant), at one scale (the largest that fits, never larger than the scale at which the main view's area fills the box) and centred. The frame therefore always lies inside the picture, with no clamping and no special case for a main view that looks at empty space. When the main view is inside the document's bounds the fitted area does not depend on the viewport at all, so panning there only moves the frame. This is a pure function in the platform layer next to `mirrorViewport`: it takes the viewport, the main view's size, the document bounds and the box's width and returns the viewport the minimap paints with, the scale, and the frame rectangle in box pixels.
Alternative: fit the document only and clamp the frame to the box edge. Rejected: a frame that sticks to the edge no longer shows where the main view is, and the pointer-to-world mapping needs a second rule.

### D4: Reading the document's bounds is cheap, and slightly generous
The picture needs the union of the bounds of everything in the scene. Checked against the code: the scene keeps one spatial index (a tree whose leaves hold each entry's bounds grown by a margin of 8 world units, and which re-fits an entry only when it moved out of its grown box or shrank a lot), and the index has no read of its overall bounds today. So the union is added there: `bounds()` on the spatial index interface (both implementations: the tree answers from its root in O(1), the brute-force one by a pass), and a `contentBounds()` read on the scene that forwards it. Because the stored boxes are grown and re-fitted lazily, the answer is a little larger than the tight union (by about the margin, more for an entry that shrank a lot). For a picture of the whole document that is the right kind of error: nothing is ever cut off, and the extra is a few world units. The bounds are read at most once per frame, when the scene changed.
Alternatives: a tight union by a pass over all entries on every committed change (O(n); at 50,000 entries it would be paid on every drag commit), or a union kept as entries change (cannot shrink on a removal without a pass). Rejected for those costs. Task 1.1 confirms the tree's root really covers every leaf after removals and updates before anything relies on it.

### D5: The frame is a DOM element; the nodes stay on the canvas
The box holds the canvas (nodes and connections) and one absolutely positioned element for the frame, placed with a transform and sized from the frame rectangle of D3. A move of the frame changes only that element's style, so a pan paints no nodes while the fitted area is unchanged. The nodes' layer is dirty when the scene, the box size, the theme or the fitted area changes (the fitted area is compared by value to the one last painted, so a pan inside the document never marks it). Alternative: draw the frame on the same canvas, which repaints every node on every pan; at 50,000 nodes that is the 70 ms of the first change per frame, so the cost would be paid by exactly the graphs that need a minimap.
The frame's fill and border are two new tokens (`minimapFrameFill`, `minimapFrameStroke`) in the registry, the token list and the theming reference, like the box's.

### D6: Input belongs to the minimap's box
The box has `pointer-events: auto` and a pointer handler while the minimap is shown (it was `none` before, so a press used to reach the view beneath).
Checked against the code: the main view's input listens on the view's root element, and the box is a child of it, outside the overlay layer that the input's scoping knows about, so it would treat a press on the box as a press on the canvas and start a tool. So the box stops the events the root listens to (pointer down, move, up and cancel, lost capture, context menu and wheel) before they bubble, and the wheel is also prevented, so the page does not scroll under it. This is the same kind of rule the controls panel follows for presses and wheel, kept in the box's own file. No second input router and no change to the main view's input.
The handler captures the pointer on press. A press on the frame starts a drag with the offset between the pointer and the frame's centre kept. A press elsewhere computes the world point under the pointer, asks the viewport animator for a smooth move that centres it, and starts the drag with the offset zero, so the frame continues under the pointer; the first move of the drag takes the viewport over from the easing, as any other viewport change does. A move maps the pointer to a world point through the picture's scale and sets the viewport (immediate, no easing). A release or a cancel ends the drag. The handler only reads the view's viewport and sets it through the existing viewport and animator; it never calls a model command, so history, selection and the lock are not involved, and the lock does not stop it.
While a drag runs, the fitted area is frozen at its value on press; on release it is computed again, and the picture changes at most once, after the person has let go. A frame dragged past the document's edge stops at the picture's edge, because the pointer cannot leave the box's picture; this is acceptable and predictable.
Cursor: `grab` over the frame, `grabbing` while dragging, `pointer` elsewhere on the box.

### D7: Accessibility
The box stays `aria-hidden` and out of the tab order. It is a pointer shortcut for what the main view already offers from the keyboard (arrow panning, zoom and fit commands, the controls panel), so nothing is only reachable with a pointer. The spec says so in the requirement on input (keyboard input is not taken) and the docs tell an app that wants a labelled control to add its own.

### D8: Removing the old picture
`mirrorViewport` and its test go; `view-minimap.ts` asks the new fit for the picture instead. The minimap layer, the box, the placement code and the React prop need no change in shape. A minimap on a view that is not measurable shows nothing, as before.

## Risks / Trade-offs

- [The box's pointer handler could leak events to the main view's input router, which listens on the view's root and takes anything inside it for the canvas] → stop propagation at the box for every event type the root listens to, and a browser test that a drag on the minimap with the move tool active moves nothing (the scenario in the spec).
- [A frame that ends at the picture's edge during a drag feels sticky] → the main view's own limits are not changed; reconsider only if the consumer reports it.
- [A paint of every node at 50,000 entities is about 70 ms] → painted only on scene, size, theme and fit changes, never on a pan inside the document; measured in task 4.1; the lower repaint rate for the largest graphs stays on the backlog.
- [The fitted area changes while the main view is outside the document, so the nodes repaint on each pan frame there] → only while looking at empty space; the same cost as one full paint, and no worse than the old picture, which painted on every pan; measured in task 4.1.
- [`bounds()` on the spatial index and `contentBounds()` on the scene widen core types] → both read data the index already holds; any new public name is listed in the public-surface test with its reason.

## Migration Plan

Breaking for the picture only: an app with a minimap sees the whole document and a frame, and presses over the minimap no longer reach the view beneath. The option and handle are unchanged. The two new theme tokens have defaults. Noted in the changelog; the project is pre-release.

## Open Questions

- Whether the minimap's input needs an off switch (an `interactive` option); not added until an app asks.
- Whether the picture should show the main view's area dimmed outside the frame (the frame as a window) instead of a tinted frame. The tokens above allow a tinted frame; the dimming needs a third token. Start with the tinted frame and ask the consumer.
