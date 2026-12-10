# Proposal

## Why

A newcomer can only see the editor by cloning the repository and running `npm run demo`. For
a web library a link that opens the editor in the browser shows more than any text: nodes to
drag, ports to wire, groups to move.

## What Changes

- A new workflow builds the plain JavaScript demo from `main` on every push and deploys it
  to GitHub Pages, at `https://paceholder.github.io/nodeeditor-js/`.
- The workflow test covers the new file: actions pinned by commit, and write access only
  where the deploy needs it.
- A script `demo:site` builds what the site serves. For now that is the plain JavaScript
  demo; the planned demo gallery (`add-demo-gallery`) replaces it with an index of small
  demos.

New requirement: a live demo site, built from `main`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `packaging`: a live demo site.

## Out of scope

- The README picture and demo link: they belong to `add-demo-gallery`, so the picture shows
  the gallery and not the current demo.
- A documentation site (VitePress and TypeDoc); a later change can add it under the same
  Pages site.
- Building the demo from release tags: the demo shows `main`, which can be ahead of the
  latest release; the gallery's index will say so.
