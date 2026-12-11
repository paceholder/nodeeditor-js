# Design

## Target roles

Today `isOverlayContent(target, overlay)` answers one yes or no, and every listener drops
an event whose target is inside the overlay. It is replaced by one pure function in
`interact/input/input-scope.ts`:

```ts
type TargetRole = "canvas" | "control" | "typing" | "captured";
targetRole(target, overlay): TargetRole
```

- Outside the overlay: `typing` for a typing target, otherwise `canvas`.
- Inside an attached overlay element whose pointer mode is `"all"`: `captured`.
- Inside a `"controls"` element: `typing` for a typing target, `control` for a control
  (or anything inside one), otherwise `canvas`.

Pointer down, pointer move (hover), wheel and the context-menu listener act only on
`canvas`. Keys keep today's rule: nothing from overlay content runs a graph shortcut.
A press on the `canvas` part of an overlay focuses the editor, so keys work right after.

## Where the mode lives

The overlay host writes the attached element's mode to `data-nodeeditor-pointer` when it
attaches or re-anchors it; the input layer reads it from the closest attached element. Both
modules are in the interact layer and neither imports the other. A data attribute also keeps
the classification a pure function over element-like values, testable without a DOM.

## Defaults by anchor

Content on a node (a slider, a readout) is part of the node, so presses that miss its
controls belong to the node. Menus and popovers are separate surfaces built from any
elements (often `<div>` items), so they keep every press. Each default can be overridden.

## Typing targets

`isTextTarget` becomes `isTypingTarget`: `TEXTAREA`, `SELECT`, editable content, and
`INPUT` of a text-like type (text, search, email, url, tel, password, number, date and
time types). The focus-on-press rule and the key rule use it.
