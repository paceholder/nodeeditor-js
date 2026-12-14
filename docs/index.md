# Reading order

Audience: everyone new to the library.

Read the pages in this order. Each one assumes the pages above it.

## For everyone

1. [README](../README.md): what the library is, how to install it, and a first example.
2. [Glossary](glossary.md): the words these pages use, each with one meaning.
3. [Where the code runs](concepts/architecture.md#where-the-code-runs): the page, your app code, the
   model, the view and the backend, and which side calls which function.

## Guides, read in order

4. [Installing](guides/installing.md): what to depend on, what the install builds, and
   which Node and TypeScript settings work.
5. [The core model](guides/core-model.md): results, IDs, records and reading the graph,
   the parts everything else is built on.
6. [Using the model](guides/using-the-model.md): create a graph, edit it, listen to
   changes, undo, save and load.
7. [The view](guides/view.md): show a model in the browser, give node types a look, load
   pictures.
8. [Theming](guides/theming.md): colours, fonts and light and dark modes, from CSS or code, with
   your own design system.
9. [React](guides/react.md): mount the editor in a React app, read editor state in
   components, add controls.
10. [Groups](guides/groups.md): frames around nodes, in the model and in the view.
11. [Synced models](guides/synced-model.md): a graph that a backend keeps; answering
    edits, syncing, pending edits and conflicts.

## Reference and contributor pages

12. [Interaction](reference/interaction.md): tools, gestures, shortcuts and navigation.
13. [Format](reference/format.md): the snapshot and document format, loading, errors and limits.
14. [Geometry](reference/geometry.md): coordinate spaces, the spatial index and picking.
15. [Architecture](concepts/architecture.md): how the library is put together and why, for
    contributors.
16. [Releasing](contributing/releasing.md): how versions are published to npm, for the
    maintainer.

## What the library is not

It edits and draws graphs. It does not give them a meaning:

- It does not run a graph as a workflow.
- It does not carry values along connections.
- It does not schedule or order work between nodes.
- It knows nothing about units; a port's type key is only a string the policy compares.
- It has no nested graphs: a group is a frame around nodes, not a graph inside a node.

## Touch and pen

Mouse, touch and pen all go through the browser's pointer events and the same tools. A
press turns into a drag after 3 CSS pixels with a mouse and 6 with touch or a pen. Two
fingers on the view zoom it and pan it (pinch); a second finger cancels whatever the first
one started. There is no pinch or rotate gesture for a node. A touch held still raises the
context-menu event, when the app listens for it. Touch has no hover. See
[interaction](reference/interaction.md#5-navigation).

## Not built yet

Open work is listed in the
[backlog](https://github.com/paceholder/nodeeditor-js/blob/main/openspec/backlog.md).

Previous: [README](https://github.com/paceholder/nodeeditor-js/blob/main/README.md) | Next: [Glossary](glossary.md)
