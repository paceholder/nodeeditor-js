# Design

## D1. One Vite app, one folder per demo

`examples/gallery/index.html` is the index. Each demo is a folder `NN-name/` with
`index.html`, `main.ts` (calls `mount` on the page) and `example.ts`, which exports
`mount(root)`: it builds the whole demo into `root` and returns a `dispose` function. Keeping
`mount` apart from `main` lets the smoke test mount every demo without loading a page. The
Vite config finds the pages by scanning the folders. A catalog module lists title, summary
and folder of each demo; the index and the smoke test both read it, so a demo cannot be
missing from either.

## D2. Public API only

Demos import only the package specifiers (`@paceholder/nodeeditor-js`,
`.../view`, `.../view/advanced`, `.../react`), resolved to source by aliases as in the other
examples, and are type-checked by `npm run typecheck`. A headless test fails when a gallery
file imports from `src/`.

## D3. Page layout and furniture

Every demo page has the same layout: the editor fills the left, a side panel of about 300
pixels sits on the right, and below a narrow screen width the panel moves under the editor.
The panel has the same sections in the same order, each optional: description, "Try this",
settings, legend, state, source link. Settings are plain checkboxes, radio buttons, sliders
and buttons bound to real view or model options, each with one line that says what it does.
The state section reads the model or the view through public API and events (for example
the history state and its change events for the undo stack), so it also shows how a host
listens.

The style is minimal: system font, neutral greys, one accent colour, thin rules between
sections, no shadows or gradients, and light and dark that follow the editor's theme. The
helpers that draw the panel never wrap a library call, so the code a reader copies is the
code that calls the library. The source link points to the demo's folder on GitHub at
`main`.

## D4. Clear, generic content

Each demo tells one small story with plain names: "Source", "Filter", "Mixer", "Output" for
the first graph; a valve, a pump and a tank drawn as small SVG pictures for the symbols;
"Sensor", "Controller", "Display" for the ports and rules. No made-up product names, nothing that
looks half physical, and no computation behind the wires.

## D5. Port the old gallery, do not copy it

The seven old demos are read from the tag `pre-gallery-rebase2` and rewritten against
today's API. Each new demo is checked in the browser by hand before its commit, besides the
smoke test. The old screenshot script is ported too.

## D6. The site is the gallery plus the performance demo

`demo:site` builds the gallery to `demo-dist/` and the performance demo into
`demo-dist/perf/`; its Vite config already uses `base: "./"`. Every page on the site follows
one pattern, so nothing old and unexplained stays: the plain JavaScript demo is not
published (it remains the local sandbox, `npm run demo`), and the React demo is rebuilt as
gallery demo 9, a React page in the same Vite app. The performance demo gets a short side
panel in the same style. The `demo:*` scripts stay for local work. The index says the site is built from `main`, which can be ahead of the version
on npm.

## D7. Smoke test

`examples/gallery/gallery.browser.test.ts`, in the existing browser project, mounts each
catalog entry into a sized container, lets two frames pass, records `console.error` and
`window` error events, then disposes and checks that nothing is left in the container.

## D8. README picture

The screenshot script builds the gallery, serves it from a throwaway static server, opens a
chosen demo in a fixed viewport in the installed Google Chrome, performs its scripted steps
and saves a PNG under `docs/images/`. The README shows it by absolute address (the README is
also shown on npm, where relative paths do not resolve) and links it to the live demo. A
README test checks the picture and the link.

## D9. Delivery in pull requests

1. The shell, the side panel, the catalog, the smoke test, `demo:site` and demos 1 to 4.
2. Demos 5 to 9 and the performance demo's panel.
3. The screenshot script, the README picture and link, and the archive.

Each demo is its own commit with its smoke entry; API findings go to `notes.md` in the
same commit.
