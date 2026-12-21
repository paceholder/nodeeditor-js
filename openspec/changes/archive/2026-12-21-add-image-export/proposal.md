# Proposal

## Why

People put their graphs into documents, reports and tickets. Today the only way is a screenshot,
which shows the current zoom, the selection and the window's edges. An app cannot do better by
itself: copying the view's canvases gives the same picture, with pictures still loading left out
and nothing said about HTML on nodes.

## What Changes

- **A new view method**, `view.exportImage(options)`, draws the graph into a PNG and returns it as
  a `Blob`, with its size and a list of what could not be drawn.
- **What is drawn:** the whole content (the default), the visible area, or only the selection.
- **How it looks:** the same painters and theme as the view at full detail, whatever the zoom is
  now, without selection, hover, previews, padlocks or presence. The background is the theme's
  colour without the grid, or transparent.
- **Pictures are waited for.** The export finishes when every picture it needs has loaded or
  failed, or after a time limit.
- **Nothing is left out silently.** HTML content on nodes, failed or late pictures and painters
  that threw are listed in the result.
- **Too large is an answer, not a crash.** An image above the size limit is rejected with the
  largest scale that fits.

The app saves, copies or uploads the `Blob`; the library starts no download.

Requirement implemented in part: "Image export (SHOULD)", its PNG half.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `canvas-view`: five requirements are added for the PNG export. The existing "Image export
  (SHOULD)" requirement stays as it is.

## Out of Scope

- SVG export: postponed by the owner; the design lists what it would meet.
- Drawing HTML content into the image, PDF, splitting a large graph over several images, export
  without a browser, and a built-in export button, command or download.

## Impact

- New module `src/view/render/export/`; small additions to `mount-view.ts`, `view-types.ts` and the
  overlay host (listing which nodes carry HTML).
- Public surface: the method on `ViewHandle` and the types `ImageExportOptions`, `ImageExport`,
  `ImageExportMissing` and `ImageExportRejection` on the `view` entry; two rejection codes in core.
  The ceiling on exported names rises by four.
- The view guide, a gallery demo and the changelog. Not breaking.
