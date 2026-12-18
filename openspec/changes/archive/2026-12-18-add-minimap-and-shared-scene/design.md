# Design

## Context

Each view binds the model through `bindModel`, which creates a geometry scene of its own (bounds, hit shapes, paths and the spatial index) from the view's geometry registry, route registry and layer order. The scene does not depend on the viewport or the theme, so two views of one model with the same registrations compute identical data twice. One input does differ per view: `raised`, a callback that tells the scene which nodes are selected, so the scene can draw and pick them above the others. The scene layer already paints the overview level from batches of rectangles, with no painters, at a measured cost far below that of the card painters. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- A second view, and the minimap, add no second spatial index, no second set of bounds or paths, and no second model subscription for the scene.
- The minimap's painting cost follows the entities in the shown area and nothing else, and an idle minimap costs nothing.
- One implementation of the zoom, fit and lock panel, rendered by plain DOM and by React from the same controller.
- Render settings of one kind for every view and the minimap, each with its own values.

**Non-Goals:**
- A minimap of the whole graph with a draggable frame; input of any kind in the minimap.
- Other panel buttons, or a panel with menus.
- Sharing anything else between views (assets, painters): a view keeps its own, as today.

## Decisions

### D1: Share the scene by mounting a view on another view's scene
`mountView(element, { model, shareSceneWith: otherView })` takes the scene, geometry registry, route registry and layer order from `otherView`. A scene is reference counted: it is disposed with the last view that uses it. Passing registrations of its own together with `shareSceneWith` is a misuse error, so two views can never disagree about what the scene holds.
Alternatives: sharing by model automatically (a cache keyed by the model object) hides what a view costs and what it may configure, and needs a module-level or model-level registry; sharing by passing a scene object around makes the app own a core type. Explicit `shareSceneWith` keeps the owner visible and needs no registry.

### D2: Selection order moves from the scene to the view that asks
`raised` is the one per-view input of the scene. Painting and picking take the view's selection as an argument at the call (the picking source already receives `raised`), instead of the scene holding it. The scene then has no per-view state. First task is a spike that lists every place the scene reads `raised` and confirms none of them is cached in the index; if one is, that part stays per view and the index stays shared.

### D3: The minimap is part of the view, not a second view
The minimap is an option of `mountView` (`minimap`) with a handle on the view (`view.minimap.setPlacement`, `setVisible`). It has one extra canvas in the view's element and one more frame layer, and paints with the same scene-layer routine at the overview level, with the viewport mapped by the scale (small width over main width): zoom times scale, pan times scale. It owns no viewport, no selection and no hover, so there is no second view to keep in step and nothing to dispose twice. It is the same code as the demo's `followMainView`, minus the second view.
Alternative: a separate `mountMinimap(view)` needs the view's scene, registries and theme exposed through the handle, which widens the public surface for one consumer. A view option needs nothing new public.

### D4: Overview detail, no overlays
The minimap calls the overview painter with a view state that has no selection, no hover and no hidden entities, so a node being dragged stays at its old place until the commit (the spec says so). Painters are not called, so a custom painter costs nothing. Node and wire colours come from the style tokens by node type and kind, so a per-type colour of the theme shows, and an image-symbol node keeps its icon colour (the overview already does this).

### D5: Placement is a corner or none, drawn by the view
The view positions the minimap's container in one of four corners with an inset; `none` removes it from painting (no frame layer dirty). Overlap with the controls panel or anything else is the app's to avoid. The minimap passes pointer events through (`pointer-events: none`).

### D6: One viewport animator for smooth zoom and smooth fit
A small animator in the platform layer eases the viewport from where it is to a target (zoom and pan together) on the frame scheduler, one frame at a time. The zoom commands pass a target about the centre of the view (`ZoomArgs.smooth`), and repeated presses add to the same target; fit passes the viewport that shows all nodes, so the fit computation has to be callable without applying it (task 3.1 checks `view-fit`). Any other viewport change cancels it; `prefers-reduced-motion` turns it into the plain jump; the limits are applied by the viewport as for any change. The tools that exist today are the frame scheduler, `viewport.set` and the fit computation; nothing animates a viewport yet, so the animator is new but has no other dependency.
Alternative: animate inside the panel (what the demo does). Rejected: keyboard commands and an app's own calls would not get it, and the cancel rule needs the viewport.

### D7: Controls written once: a controller, two thin renderers
The panel's logic is a framework-neutral controller in the view layer: `createViewControls(view, options)` returns the list of buttons (name, accessible label, disabled with the command's reason, pressed state, `press()`), notifies on change (command availability, lock event, zoom limits), and owns the zoom step, the smooth presses and the corner. Two renderers draw it and nothing else: a plain-DOM mount in the view entry (`mountViewControls`), and the react `ViewControls`, which reads the controller through a hook and renders JSX, so its props (`corner`, `buttons`, `zoomFactor`, `labels`, `icons`, `children`, `className`, `style`) and its app buttons stay. A renderer that decides enable, disable or lock behaviour of its own is a defect. The controller sits next to the mount files (view layer 8); react (layer 9) imports it from the view entry.
Alternatives: keep the React component as the only panel (plain-view apps get none, the demo needs its own copy), or write the DOM panel and the React panel separately (two sets of behaviour to keep in step). Both rejected for the reason you gave: write it once.

### D9: Render settings are one kind of thing
A view's render settings (theme input, detail thresholds) already have one type. The minimap's option takes that same type, with the overview level as its default, so a theme that styles one view styles the other and a setting is changed in one place for the view it belongs to. A second view on a shared scene (D1) takes the same settings as any view.

### D8: The react prop
`minimap` on the mounting component, forwarded to the view's option, updated through the handle for placement changes.

## Risks / Trade-offs

- [Sharing the scene touches the core of how views bind, so every view test is a regression test] → keep `shareSceneWith` additive: a view without it binds exactly as today, and the shared path is added behind the same tests plus new ones; run the full browser suites in both browsers.
- [A shared scene means one view's repaint cost depends on the other's model events] → one model subscription marks every view of the scene; measure with the performance page before and after.
- [Per-view `raised` might be baked into cached picking results] → the spike in task 1.1 decides; if needed the index results are cached per view only for the selected-first ordering.
- [A minimap on a very large graph paints as many rectangles as the main view at the same area] → the overview batches cost about 0.6 ms per 10,000 rectangles in the quick test; measure at 50,000 on the performance page and set a budget in the performance spec if needed.
- [The easing constant feels wrong on another device] → one named constant; no setting until someone asks.
- [Defaults change: the panel's step goes from 1.25 to 1.4] → pre-release, no consumers pinned to it; noted in the changelog.

## Migration Plan

All additions. A view without `shareSceneWith`, without `minimap` and without `smooth` behaves as before. The one visible change is the panel's default zoom step, noted in the changelog.

## Open Questions

- Whether `mountViewControls` also takes a container to render into, or only the view's overlay layer; the corner placement works either way.
- Should the minimap offer a plain-rectangles versus zoom-chosen detail switch as the demo has? The spec fixes the overview level; add the switch only if a consumer asks.
