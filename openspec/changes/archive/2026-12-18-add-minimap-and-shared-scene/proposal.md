# Proposal

## Why

An app that shows one model in a second place, such as a small overview in a corner or a preview next to an editor, mounts a second view today. Every view builds its own geometry scene (node and connection bounds, port positions, paths and the spatial index) even though that data depends only on the model and the registrations, so a second view doubles the memory and the rebuild work, and a minimap would pay that for a picture of rectangles. The bundled zoom buttons also jump in one step, which feels abrupt next to the animated fit and wheel zoom of other editors. The minimap demo in the gallery shows what an app can build today; this change makes it cheap and makes it a feature.

## What Changes

- Views of one model share one geometry scene when they use the same registrations: a view can be mounted on the scene of another view, so a second view adds no second index and no second set of bounds and paths. The scene lives as long as any view uses it.
- New opt-in minimap: a small view of the same model in a corner of the main view that shows exactly the area the main view shows, same shape and corner to corner, drawn at the overview level (plain rectangles and wires, no titles, ports or painters), with no input, no selection and no hover. It draws from the main view's scene, and its placement is one of the four corners or none.
- Smooth view changes: the zoom commands and the fit command take an option that eases the viewport (zoom and pan together) towards its target, adds up repeated presses, stops at the limits, is cancelled by any pan, zoom or fit of the user, and is skipped when the person prefers reduced motion. One small viewport animator serves both.
- View controls written once: the zoom in, zoom out, fit and lock panel moves into the view layer as a framework-neutral controller (buttons, labels, availability with reasons, lock state, smooth presses, corner placement), with a plain-DOM mount in the view entry. The react `ViewControls` becomes a thin renderer of the same controller, keeping its props, class names, icons and app buttons. Its default zoom step becomes 1.4.
- Per-view render settings are one kind of thing: a view, a second view and the minimap take the same theme and detail settings, each with its own values; the minimap's defaults are the overview level.
- The react `NodeEditor` takes a `minimap` prop.

## Capabilities

### New Capabilities
- `minimap`: the opt-in small view that mirrors the main view's area at the overview level, its placement, size and what it does not show.
- `view-controls`: the zoom in, zoom out, fit and lock panel of a view, independent of any framework.

### Modified Capabilities
- `canvas-view`: views of one model share one geometry scene; render settings are per view and of one kind.
- `interaction`: the zoom and fit commands can run smoothly.
- `react-integration`: the `minimap` prop of the mounting component; the controls panel becomes the react rendering of the view's controls.

## Impact

- `src/view/platform/model-binding.ts` and `src/core/space/scene`: a scene owned by a count of views instead of one view; the paint order of selected nodes moves from the scene to each view if that proves necessary (see design).
- `src/view/` mount code: the `minimap` option and handle, one more canvas and frame layer, the viewport animator, `shareSceneWith`, the controls controller and its DOM mount.
- `src/react/`: the `minimap` prop; `ViewControls` rendering the shared controller.
- Theme: the minimap's border and background use existing tokens first; any new token is listed in the theme reference.
- Demos: the minimap demo (already in the gallery) moves to the built-in minimap; the themes demo with two views mounts the second view on the first one's scene; a demo shows the controls panel on the plain view and in React.
- Docs: the view guide, the react guide, the theming reference, the changelog.
- Out of scope: a minimap that fits the whole graph with a draggable frame (it stays on the backlog); a minimap showing selection or hover; picking, panning or any input in the minimap; other panel buttons.
