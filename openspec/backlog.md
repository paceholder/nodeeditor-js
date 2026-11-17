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
| 1 | `stage-releases-for-approval` | 1 of 4 | Workflow changed; 3.2 needs a real staged release | The next release, approved on npmjs.com with two-factor authentication |
| 2 | `add-reconnect-tool` | 9 of 9 | Implemented and verified on the local branch `add-reconnect-tool`; not merged to `main` yet, so its 9 tasks stay open here | Owner decision to merge; then archive |
| 3 | `snap-node-corner-to-grid` | 5 of 5 | Planned; node moves snap the top-left corner of the displayed bounds to the grid instead of the centre (host proposal P3b, without an option) | Nothing |
| 4 | `add-capability-defaults` | 7 of 7 | Planned; model-wide default capabilities and a switch to refuse creation up front (host proposal P1) | Owner confirmation that `readOnly` stays separate (design D4) |
| 5 | `add-icon-tint` | 5 of 5 | Planned; an optional tint colour for monochrome SVG icons, part of the asset cache identity (host proposal P2) | Nothing |
| 6 | `add-docking` | 10 of 10 | Planned; snap and connect-only modes, policy-driven compatibility | Nothing |
| 7 | `fix-safari-clipboard` | 16 of 16 | Planned; hidden clipboard proxy for WebKit | Owner decision on scope; needs a real Safari for the manual checklist |
| 8 | `add-host-integration-checks` | 25 of 25 | Planned; verification of host-facing behavior, then fixes for gaps | Nothing |
| 9 | `cache-picking-polylines` | 9 of 9 | Planned; measure first, cache only if the numbers justify it | Owner decision on thresholds |
| 10 | `close-archive-gaps` | 19 of 19 | Planned; sentences and scenarios in existing specs | Task 3.3 needs a named reference machine and memory ceiling |
| 11 | `add-keyboard-navigation` | 15 of 15 | Proposed | Owner approval: it widens the settled "keyboard shortcuts only" accessibility decision (tasks 0.1 and 0.2) |

Reasoning for the order: finish what is nearly done (1), then user-visible gestures and host
requests that are small and clear (2 to 6), then browser and host verification (7, 8), then
measured or documentation work (9, 10), then the change that needs a product decision first (11).

## Ideas without a change yet

Later queue from the roadmap; each needs a proposal before work starts, roughly in this order.

- Host proposals accepted in the reply on `research` are all planned: `add-capability-defaults`
  (P1), `snap-node-corner-to-grid` (P3b) and `add-icon-tint` (P2).
  The resync recipe and test (P6) and the token-free push recipe (P5) are folded into
  `add-host-integration-checks` as section 4c. Dropping content from outside (P8) is
  deferred until P1 exists. The submission label (P4) was dropped: the host writes its own
  label from `decodeIntents` (answered on `research`).
- HTML node content for small graphs: a node type that declares `render: "html"`. The library
  keeps geometry, ports, selection and connections; React draws only the node's inside in one
  overlay layer. Needs a documented node-count limit and an owner decision on scope.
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
- npm: trusted publisher must allow neither `npm publish` nor `npm dist-tag` (see `stage-releases-for-approval`).
- Side branches to rebuild or drop: `example-gallery`, `research-*`, `host-plain-language`.
