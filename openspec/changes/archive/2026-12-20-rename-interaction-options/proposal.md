## Why

The settings for how the pointer behaves were called tool options and sat inside `input`. A tool is
an internal word for one pointer gesture, and settings such as the wheel zoom or group dragging
belong to no single tool. The most important settings were one level down under a name that does not
say what they are.

## What Changes

- **BREAKING**: the mount option `input.toolOptions` becomes `interaction`, next to `theme`; the React
  prop has the same name. No alias is kept for the old name.
- **BREAKING**: `toolOptions()` and `setToolOptions()` on the view become `interactionOptions()` and
  `setInteractionOptions()`; `ToolOptions`, `ToolOptionsInput`, `DEFAULT_TOOL_OPTIONS` and
  `resolveToolOptions` become `InteractionOptions`, `InteractionOptionsInput`,
  `DEFAULT_INTERACTION_OPTIONS` and `resolveInteractionOptions`.
- **BREAKING**: the list of painters on the interaction layer, `view.interaction`, becomes
  `view.interactionPainters`, so that `interaction` means only the options. Its `invalidate()` is
  removed: `view.invalidate("interaction")` does the same and works for every layer. In
  `view/advanced`, `InteractionLayer` and `createInteractionLayer` become `InteractionPainters` and
  `createInteractionPainters`.
- **BREAKING**: names that said something else than what the thing is:
  - the mount option and view member `routes` become `routers`, with `RouterRegistry`,
    `RouterRegistryOptions` and `createRouterRegistry`: they hold a router per connection kind;
  - the mount option `viewState` and the type `ViewState` become `itemState` and `ItemState`: every
    answer is about one node, connection or group, while zoom and the lock are not in it;
  - the snapping mode `off` becomes `free`: port snapping works with it, so snapping is not off;
  - the type `SceneLayer` becomes `SceneItemKind` and the geometry scene's `layerOrder` becomes
    `zOrder`, as in the view: a layer is one of the view's canvases;
  - `creationRefusal` of `CommandEnvironment` becomes `creationRejection`.
- Apart from these names the options and their defaults do not change.
- The project context records where a setting goes: `theme` for how a view looks, `interaction` for
  how it behaves, the model for what is allowed.

## Capabilities

### Modified Capabilities
- `interaction`: one new requirement, "Interaction options in one place"; the requirements on the
  snapping mode, alignment and port snapping use the new names.
- `model-adapters`: the requirement on the unconfirmed flag says item state.
- `react-integration`: "Provider, mount component, and hooks" uses the new name.

## Out of Scope

- `gridStep` (what nodes snap to) and the theme's `gridSpacing` (the grid that is drawn) stay two
  settings.
- `zoomLimits` stays a mount option of its own: it also bounds fitting and zooming from code, so it is
  a limit of the view and not of the pointer.
- The tool list, keymap, clipboard options and connection chooser stay in `input`.

## Impact

`interaction-options.ts` (was `thresholds.ts`), the mount and React entries, all demos, the guides and
the interaction reference.
