# Proposal

## Why

The docs grew in layers and do not teach in order. A reader who knows QtNodes still cannot
answer basic questions from them: where the code runs, who talks to the server (the host
application's own code; the library never touches the network), what a "snapshot model", a
"reader" or a "displayed" and a "confirmed" state is, what "push" means, and which word names
what (model, graph, document, snapshot). The same ideas are explained in several files, in
different words, and the guides assume vocabulary that no page introduces.

## What Changes

- A reading order for a newcomer: what the library is, the words it uses, where everything
  runs, how data flows, the main interfaces, and only then the guides. Every page states its
  audience, what to read before it and what comes next.
- A glossary page fixes the words once: model (the object you work with), graph (its content:
  nodes, ports, connections and groups), document (a saved file: graph plus viewport and
  selection), snapshot (a graph as JSON), and the host-owned terms (host, displayed state,
  confirmed state, pending edit, push).
- New diagrams, kept in the Markdown as Mermaid (never in chat):
  - where each part runs (page, host code, library, server);
  - the two directions of communication between host code and model;
  - sequences: a drag on a local model, a drag on a host-owned model, an edit the host
    refuses, and a push that arrives while an edit waits;
  - the main interfaces and what holds what (composition; this code base has no inheritance
    hierarchies, so there is no inheritance diagram).
- The existing files are reworked in place, not shadowed by new ones: `architecture.md`, the
  `guide-*.md` files, `interaction.md`, `format.md`, `geometry.md` and `spec-coverage.md`.
  Duplicated explanations are merged into one home and linked from the others.
- The pages are plain Markdown with relative links, so a documentation site (VitePress over
  the same files, TypeDoc for the API reference) can be built from them later. The site itself
  is a separate change.
- Documentation only: no code, API or behaviour changes.

Dependency: a terminology change is proposed but not decided (`SnapshotModel` to `HostModel`,
`pushSnapshot` to `syncGraph`, one wording for model, graph, document and snapshot). This
change uses the current API names. If the owner accepts the rename, it lands first or the
docs are updated with it, so they are not written twice.

## Capabilities

### New Capabilities

- `documentation`: how the project's documentation is organised: reading order, page
  headers, the glossary and the required diagrams.

### Modified Capabilities

None.

## Impact

`docs/*.md`, `README.md` (links only), `openspec/backlog.md`, and a repository check for page
headers and links (`scripts/`). No change to `src/`, the package or the public API.
