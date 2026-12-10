# Backlog

Prioritized list of work that is specified or planned but not finished. One row per open
change in `openspec/changes/`, ranked by what to do next, followed by ideas that have no
change yet. Update this file whenever a change is proposed, reprioritized, finished or
archived: archived changes leave the list (their history is in `openspec/changes/archive/`).

Status counts are open tasks of the change's `tasks.md`. Priority is a recommendation, not a
settled decision; reorder freely.

## Open changes

| # | Change | Open tasks | Status | Blocked on |
| - | ------ | ---------- | ------ | ---------- |
| 1 | `add-demo-gallery` | 12 of 12 | Planned; ports the old gallery to today's API and adds the newer features | The live demo site (`publish-live-demo`) |
| 2 | `add-docking` | 10 of 10 | Planned; snap and connect-only modes, policy-driven compatibility | Nothing |
| 3 | `fix-safari-clipboard` | 16 of 16 | Planned; hidden clipboard proxy for WebKit | Owner decision on scope; needs a real Safari for the manual checklist |
| 4 | `add-host-integration-checks` | 25 of 25 | Planned; verification of host-facing behavior, then fixes for gaps | Nothing |
| 5 | `cache-picking-polylines` | 9 of 9 | Planned; measure first, cache only if the numbers justify it | Owner decision on thresholds |
| 6 | `close-archive-gaps` | 19 of 19 | Planned; sentences and scenarios in existing specs | Task 3.3 needs a named reference machine and memory ceiling |
| 7 | `add-keyboard-navigation` | 15 of 15 | Proposed | Owner approval: it widens the settled "keyboard shortcuts only" accessibility decision (tasks 0.1 and 0.2) |

Reasoning for the order: the demo gallery the owner asked for (1), then the user-visible
gesture the specs already require (2), then browser and host verification (3, 4), then
measured or documentation work (5, 6), then the change that needs a product decision first
(7).

## Ideas without a change yet

Later queue from the roadmap; each needs a proposal before work starts, roughly in this order.

- Host proposals accepted in the reply on `research` are all done and archived: capability
  defaults (P1), the icon tint (P2) and corner snapping (P3b).
  The resync recipe and test (P6) and the token-free push recipe (P5) are folded into
  `add-host-integration-checks` as section 4c. Dropping content from outside (P8) is no
  longer blocked now that P1 exists, and needs its own change. The submission label (P4) was
  dropped: the host writes its own label from `decodeIntents` (answered on `research`).
- Icon cache memory: with tints, the asset cache keeps each reference's resolved source (SVG
  text or a raster blob) for as long as any tint of it is cached, outside `budgetBytes`.
  Count the sources in the budget, or drop raster sources once decoded. Found in the review
  before 0.4.0; costs memory, breaks nothing.
- Split files over the size rule: `reconnect-tool.ts` (about 440 lines), `view-editing.ts`
  (about 610) and `asset-service.ts` (about 370). A refactor with no behaviour change.
- HTML node content for small graphs: a node type that declares `render: "html"`. The library
  keeps geometry, ports, selection and connections; React draws only the node's inside in one
  overlay layer. Needs a documented node-count limit and an owner decision on scope.
- Detaching a selected orthogonal wire: route editing claims the press although the detach cue
  is shown. Needs an owner decision on which wins near an end.
- Taking a member out of a group by touch: a double press and hold on a member, then drag, to
  leave the group (touch has no modifier key). Idea from the owner; needs a decision.
- Waypoints on connections
- Wire jumps at crossings
- Obstacle avoidance in routing
- Replace node (swap a node's type, keeping compatible connections)
- Alignment guides while moving
- Animation hook
- Minimap
- Firefox and Safari verification (beyond the Chrome-driven browser tests)

## Housekeeping (not specs)

- Repository settings: release environment reviewers, branch protection, private vulnerability reporting.
- npm: trusted publisher must allow neither `npm publish` nor `npm dist-tag` (see `docs/guide-releasing.md`).
- Side branches to rebuild or drop: `research-*`, `host-plain-language`. The old gallery (tag
  `pre-gallery-rebase2`) is the source of `add-demo-gallery`.
