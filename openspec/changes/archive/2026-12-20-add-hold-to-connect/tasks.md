# Tasks

## 1. Check first

- [x] 1.1 Read the connection paint path and `scene-layer.ts` for what a zero-length connection draws today (a dot with a round cap, nothing, a fault) and `ConnectionEntry` for the end positions, and write the finding into `design.md` D7; verify with a headless test named for the collapsed wire rule that lists what the painter is called with for a connection whose ends coincide, and say in the finding whether anything beyond the skip in D7 is needed (port roles or sides are not expected to be)

## 2. Core command (core/edit)

- [x] 2.1 Add the `moveAndConnect` command (moves as `{ node, position }`, plus a list of connect args) composing `planMoveNodes` and the connect planner into one patch labelled "Move and connect" (D5); verify `move-and-connect.test.ts` named for the atomic dock commit rule, the one committed edit per gesture rule and the one policy for all input routes rule: one patch holds the move and the adds, one undo reverts all, one policy rejection (wrong type, occupied input) rejects the whole command with no ops and the plan result's `rejection` names it, two accepted pairs add two connections in one patch, a snapped position beyond the world range is rejected as a whole, a choice outcome is returned unresolved, a pending outcome is returned as `unverified` with nothing committed, and `execute` and `can` agree
- [x] 2.2 Verify atomicity in the history; `history` test named for the atomic dock commit rule: one entry labelled "Move and connect", redo reapplies all

## 3. Option and evaluation (view/interact)

- [x] 3.1 Add `holdToConnect: HoldToConnectOptions | false` (default `false`) to `InteractionOptions` and `resolveInteractionOptions` (D1); verify `thresholds.test.ts` named for the opt-in and suppressible docking rule: `false` is the default, a partial object keeps the other defaults, and with `portSnapping` off the evaluation is never called (in `hold-to-connect.test.ts`)
- [x] 3.2 Evaluate the pairs of `snaps` through the connect planner, every one of them, kept until the pairs or the model change (D2); verify `pair-evaluation.test.ts` named for the connecting several pairs rule and the docking candidate preview rule: accepted, pending and rejected map to the target states, a pair the policy excludes as occupied is rejected, results are identical for shuffled input, and one rejected pair is reported with its reason next to an accepted one

## 4. The move tool and the hold

- [x] 4.1 Add the `hold` drag state, the `tick` event and the transitions of D3; verify `hold-to-connect.test.ts` additions with fake time named for the hold to connect rule and the hold timing rule: nothing confirms before `holdMs`, a tick after it confirms, `holdMs: 0` confirms on entry, a changed set of pairs restarts the hold, small motion does not, leaving the zone resets it, a rejected pair never confirms, one rejected pair among accepted ones keeps all unconfirmed, and with no accepted pair nothing confirms
- [x] 4.2 Add `hold-driver.ts` on the frame clock, idle unless `needsTicks` (D4); verify `hold-driver.test.ts` with a fake clock: no frame is requested with no pair or a confirmed one, one frame per tick while a hold waits, and dispose stops it
- [x] 4.3 Commit on release: `moveAndConnect` when confirmed, the plain move otherwise (D5); verify `hold-to-connect.test.ts` named for the connect on release rule and the atomic dock commit rule: release confirmed gives one command and one undo reverts all, release unconfirmed connects nothing, a confirmed pair connects also after the node was pulled away, ports already connected are left alone, two accepted pairs connect both, one accepted and one rejected connect nothing, an out-of-range snap falls back to the plain move, a rejected plan commits only the move, Escape and lost capture commit nothing, 200 moves give one command, and the suppression modifier gives no connection
- [x] 4.4 Involved entities (D8); verify a router case in `gesture-reconcile.test.ts` named for the rule that gestures yield to any change of their entities: a local edit of a target node during a drag does not cancel it, removing the target node while confirmed cancels with `entity-removed`, an undo that moves a dragged node cancels with `entity-changed`

## 5. Pending validation

- [x] 5.1 Feed pending, accepted and rejected evaluations into the hold (D3); verify `hold-to-connect.test.ts` and a browser test named for the hold to connect under pending validation rule and the validation identity rule: pending shows the pending state and cannot confirm, an accept after the hold confirms at once, a reject shows the reason and raises `connection-rejected`, a verdict after the release has no effect, locking the view cancels, and the pairs do not flip while verdicts arrive

## 6. Drawing

- [x] 6.1 Give the rings of `add-port-snapping` their states (compatible, pending, rejected with the reason, confirmed) (D6); verify the painter test named for the distinct target states rule and the hold to connect rule: the four states draw distinct glyphs, confirmed differs by colour and size step, and no line is drawn between coincident ports
- [x] 6.2 Skip the wire of coincident ends in `paintConnections` and the overview painter, and draw the joint mark and the selected ring (D7); verify the painter tests named for the collapsed wire rule and the rule that zero-length connections stay addressable: no `painter.paint` call for coincident ends, the joint mark is drawn in the colour of the connection's kind and not drawn for touching ports without a connection, the call returns after the nodes are moved apart and the mark goes, the selected ring surrounds the mark, the mark is not drawn where ports are hidden, and a custom connection painter is never asked to draw a zero-length path

## 7. Browser, docs and gates

- [x] 7.1 Browser test `src/view/hold-to-connect.browser.test.ts` in Chrome named for the connect on release rule, the rule that undocking preserves connections and the collapsed wire rule: drag a node next to another, hold, release, assert one undo removes both the move and the connection, no wire is drawn, a joint mark shows at the anchor and touching ports without a connection show none, selecting the connection through the command API draws the ring around the mark, pulling the node away shows the wire with the same ID, releasing before the hold connects nothing, and two matching port pairs connect both, and one matching with one rejected pair connects nothing and shows the reason
- [x] 7.2 Document the option, the hold, the hidden wire and the moved vocabulary in `docs/reference/interaction.md` and the view guide, add `CHANGELOG.md`, extend the demo, rename the main spec `docking` to `hold-to-connect` and reword its titles, update `openspec/backlog.md`, run `openspec validate hold-to-connect --type spec --strict`, lint, typecheck, `npm test` and both browser suites; verify each exits with 0
