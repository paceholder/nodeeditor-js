# Reading order

Audience: everyone new to the library.\
Read first: the [README](../README.md).\
Next: the [glossary](glossary.md).

Read the pages in this order. Each one assumes the pages above it.

## For everyone

1. [README](../README.md): what the library is, how to install it, and a first example.
2. [Glossary](glossary.md): the words these pages use, each with one meaning.
3. [Where the code runs](architecture.md#where-the-code-runs): the page, your app code, the
   model, the view and the backend, and which side calls which function.

## Guides, read in order

4. [Installing](guide-installing.md): what to depend on, what the install builds, and
   which Node and TypeScript settings work.
5. [The core model](guide-core-model.md): results, IDs, records and reading the graph,
   the parts everything else is built on.
6. [Using the model](guide-using-the-model.md): create a graph, edit it, listen to
   changes, undo, save and load.
7. [The view](guide-view.md): show a model in the browser, give node types a look, load
   pictures, theme the result.
8. [React](guide-react.md): mount the editor in a React app, read editor state in
   components, add controls.
9. [Groups](guide-groups.md): frames around nodes, in the model and in the view.
10. [Synced models](guide-host-authority.md): a graph that a backend keeps; answering
    edits, syncing, pending edits and conflicts.

## Reference and contributor pages

11. [Interaction](interaction.md): tools, gestures, shortcuts and navigation.
12. [Format](format.md): the snapshot and document format, loading, errors and limits.
13. [Geometry](geometry.md): coordinate spaces, the spatial index and picking.
14. [Architecture](architecture.md): how the library is put together and why, for
    contributors.
15. [Releasing](guide-releasing.md): how versions are published to npm, for the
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
[interaction](interaction.md#5-navigation).

## Not built yet

Open work is listed in the
[backlog](https://github.com/paceholder/nodeeditor-js/blob/main/openspec/backlog.md).
