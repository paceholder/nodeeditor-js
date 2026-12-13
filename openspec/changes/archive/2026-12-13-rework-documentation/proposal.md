# Proposal

## Why

The docs grew in layers and do not teach in order. A new reader cannot
answer basic questions from them: where the code runs, who talks to the backend (the app's own
code; the library never touches the network), what a "synced model", a "reader" or a "displayed"
and a "confirmed" state is, and which word names what (model, graph, document, snapshot). "Host"
is used for the app and for the server alike. The same ideas are explained in several files, in
different words, and the guides assume vocabulary that no page introduces.

## What Changes

- A reading order for a newcomer: what the library is, the words it uses, where everything
  runs, how data flows, the main interfaces, and only then the guides. Every page states its
  audience, what to read before it and what comes next.
- A glossary page fixes the words once: model (the object you work with), graph (its content:
  nodes, ports, connections and groups), document (a saved file: graph plus viewport and
  selection), snapshot (a graph as JSON), and the terms of a synced model: backend (where the
  real document lives, remote or local), app (the code that embeds the editor and is the only
  code that talks to the backend), sync, confirmed state, displayed state and pending edit.
  The word "host" is not used for the backend or for the app.
- New diagrams, kept in the Markdown as Mermaid (never in chat):
  - where each part runs (page, app code, library, backend);
  - the two directions of communication between app code and model;
  - sequences: a drag on a local model, a drag on a synced model, an edit the backend
    refuses, and a sync that arrives while an edit waits;
  - the main interfaces and what holds what (composition; this code base has no inheritance
    hierarchies, so there is no inheritance diagram).
- The existing files are reworked in place, not shadowed by new ones: `architecture.md`, the
  `guide-*.md` files, `interaction.md`, `format.md`, `geometry.md` and `spec-coverage.md`.
  Duplicated explanations are merged into one home and linked from the others.
- The pages are plain Markdown with relative links, so a documentation site (VitePress over
  the same files, TypeDoc for the API reference) can be built from them later. The site itself
  is a separate change.
- The docs stand on their own: no comparisons with QtNodes or other libraries and no "Qt
  versus web" framing. QtNodes is named only in the README's "inspired by" line. The
  QtNodes mapping table and the size comparison in `architecture.md` go; the design
  principles they carried (one job per object, node size owned by the document only, styling in
  tiers) are kept as plain principles.
- Documentation only: no code, API or behaviour changes.

The vocabulary and the renames it needs are decided and shipped first (the synced model,
`syncGraph`, `BackendAnswer`), so the docs are written once with the final words.

## Capabilities

### New Capabilities

- `documentation`: how the project's documentation is organised: reading order, page
  headers, the glossary and the required diagrams.

### Modified Capabilities

None.

## Impact

`docs/*.md`, `README.md` (links only), `openspec/backlog.md`, and a repository check for page
headers and links (`scripts/`). No change to `src/`, the package or the public API.
