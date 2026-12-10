# Tasks

Each task is one commit. API gaps found while writing a demo go to `notes.md` in the same
commit.

## 1. Shell and first demos (first pull request)

- [ ] 1.1 Add `examples/gallery`: Vite config scanning demo folders, catalog, index page, the side panel layout and its minimal style, the smoke test `examples/gallery/gallery.browser.test.ts` and the public-API import test; make `demo:site` build the gallery and the performance demo into `demo-dist/`, and add `demo:site:preview` that serves the built site on port 4173; port the old findings that still hold into `notes.md`; verify typecheck, both tests and `npm run demo:site`
- [ ] 1.2 Demo 1, first graph, with the undo and redo stack in the panel; verify the smoke test and by hand in the browser
- [ ] 1.3 Demo 2, icons and symbols with tint swatches; verify the smoke test and by hand
- [ ] 1.4 Demo 3, connections, with routing and reconnect settings and a legend of kinds; verify the smoke test and by hand
- [ ] 1.5 Demo 4, ports and rules, with the port legend, the rules table and the refusal log; verify the smoke test and by hand

## 2. More demos (second pull request)

- [ ] 2.1 Demo 5, node content: custom painter and HTML overlay
- [ ] 2.2 Demo 6, groups, with the icon legend and the membership readout
- [ ] 2.3 Demo 7, themes and two views of one model
- [ ] 2.4 Demo 8, host and saving: lock, read-only nodes, JSON save and load, delegated creation and the duplicate intent with the intent log
- [ ] 2.5 Demo 9, React app: rebuild the React demo as a gallery page with the inspector and the undo and redo stack from hooks; remove `examples/react` once the page covers it
- [ ] 2.6 Side panel for the performance demo: what it measures, the node count, how to read the numbers

Each verified by the smoke test and by hand in the browser.

## 3. Picture and README (third pull request)

- [ ] 3.1 Port the screenshot script, take the README picture into `docs/images/`, open the README with it linked to the live demo, name the demo address and say it is built from `main`; extend `scripts/readme.test.ts` with a test named for the README shows the editor rule; check the live site after the deploy
