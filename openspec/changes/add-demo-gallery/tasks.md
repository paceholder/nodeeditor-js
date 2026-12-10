# Tasks

Each task is one commit. API gaps found while writing a demo go to `notes.md` in the same
commit.

## 1. Shell and first demos (first pull request)

- [x] 1.1 Add `examples/gallery`: Vite config scanning demo folders, catalog, index page, the side panel layout and its minimal style, the smoke test `examples/gallery/gallery.browser.test.ts` and the public-API import test; make `demo:site` build the gallery into `demo-dist/`, and add `demo:site:preview` that serves the built site on port 4173; port the old findings that still hold into `notes.md`; verify typecheck, both tests and `npm run demo:site`
- [x] 1.2 Demo 1, first graph, with the undo and redo stack in the panel; verify the smoke test and by hand in the browser
- [x] 1.3 Demo 2, icons and symbols with tint swatches; verify the smoke test and by hand
- [ ] 1.4 Demo 3, connections, with routing and reconnect settings and a legend of kinds; verify the smoke test and by hand
- [ ] 1.5 Demo 4, ports and rules, with the port legend, the rules table and the refusal log; verify the smoke test and by hand
- [x] 1.6 Index cards with screenshots: `scripts/screenshots.mjs` (`npm run screenshots`) shoots the editor area of every demo in the light and the dark scheme into `examples/gallery/thumbs/`; the index shows each demo as a card with its thumbnail for the current scheme; a test names a demo without both thumbnails

## 2. More demos (second pull request)

- [ ] 2.1 Demo 5, node content: custom painter and HTML overlay
- [ ] 2.2 Demo 6, groups, with the icon legend and the membership readout
- [ ] 2.3 Demo 7, themes and two views of one model
- [ ] 2.4 Demo 8, host and saving: lock, read-only nodes, JSON save and load, delegated creation and the duplicate intent with the intent log
- [ ] 2.5 Demo 9, React app: only what React adds: React sliders inside Red, Green and Blue nodes (`NodeOverlay`, one undo step per drag), a React readout in a Colour node that shows what arrives at each input and the mixed colour, computed by the page from the wires (the library has no data flow), and an inspector that edits the selected node's title and value both ways, with the undo and redo stack; each panel part names its hook; remove `examples/react` and its scripts, and point the docs to the gallery page
- [ ] 2.6 Performance as gallery page 10 in the same layout: what it measures, the node count, how to read the numbers

Each verified by the smoke test and by hand in the browser.

## 3. Picture and README (third pull request)

- [ ] 3.1 Use the screenshot script (task 1.6) to take the README picture into `docs/images/`, open the README with it linked to the live demo, name the demo address and say it is built from `main`; extend `scripts/readme.test.ts` with a test named for the README shows the editor rule; check the live site after the deploy
