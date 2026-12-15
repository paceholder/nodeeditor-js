# Tasks

## 1. The validator sees the replaced connection (core/edit)

- [x] 1.1 Find out how the commit-time check can tell a reconnect (D2) and write the finding in a note in this file; verify by a failing test `verdict-replacing.test.ts` named for the validator sees the replaced connection rule: a reconnect gets a verdict, its commit finds it and the validator is called once
- [x] 1.2 Add the optional `replacing` to `VerdictProposal`, set it from a reconnect, and include it in the verdict key; verify `verdict-replacing.test.ts`: dropping a wire end back on its own port reaches the validator with the connection's ID, a new connection carries none, a stored verdict of one kind of request is never used for the other, and the commit finds the gesture's verdict
- [x] 1.3 Document the field in `docs/guides/synced-model.md` or the page that describes the validator; verify by reading the page and `npm test` (the docs scripts)

## 2. The colour of the connection being drawn (view/render)

- [x] 2.1 Take the kind from a reconnect and from the accepted plan of the candidate (D1) and stroke the preview with `resolveStyle`; verify `connect-preview-painter.test.ts` named for the connection being drawn takes the colour of its kind rule: a reconnect has its kind's colour from the first frame, a new connection takes the colour on a candidate and the general colour on empty space, a kind without a value gives the general colour, and the line is still dashed
- [x] 2.2 Check the finished connection has the same colour at release; verify a browser test in Chrome and Firefox that compares the pixel of the provisional line and of the committed line

## 3. The ring of the grab cue (view/render)

- [x] 3.1 Draw the ring at the end of the solid part (D3); verify `wire-grab.test.ts` named for the ring rule: the ring is at the path point of `until`, uses the wire's colour, does not move inside the zone, is solid when the theme draws wires dashed, is not drawn when the solid part is shorter than the ring, and is gone with the cue
- [x] 3.2 Look at it in the gallery with a dashed theme at zoom 0.5, 1 and 2; verify by a screenshot check in Chrome and note the result in the pull request

## 4. Words and release

- [x] 4.1 Say in `docs/guides/view.md` and `docs/guides/theming.md` that a selected connection is a plain outline in the selection colour; verify by reading both pages
- [x] 4.2 Add the entries to `CHANGELOG.md`, update `openspec/backlog.md`, run `openspec validate --specs --strict`, lint, typecheck and both browser suites; verify each exits with 0
- [ ] 4.3 Archive the change with `/opsx:archive` and sync the delta specs; verify `openspec/specs/` holds the new requirements

## Notes

- **1.1 How the commit check tells a reconnect.** The reconnect command makes an update of the
  connection's `from` or `to`, and nothing but a reconnect does. So the check passes `replacing`
  for such an update and nothing for an added connection. The proposal that reaches the
  validator travels in the `missing` list of an `unverified` result, so that list carries
  `replacing` too, and the view's verdict driver and `verifyConnections` pass it on. The
  design stands.
