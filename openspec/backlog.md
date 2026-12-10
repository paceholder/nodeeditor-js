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
| 1 | `publish-live-demo` | 1 of 2 | Workflow ready; Pages to be enabled | Owner enables Pages (source: GitHub Actions) after merge |
| 2 | `add-demo-gallery` | 5 of 13 | In progress: gallery shell, index cards with screenshots, site build, demo 1 (first graph), demo 2 (icons and symbols), demo 3 (connections), demo 4 (ports and rules), demo 9 (React app) and the performance page done | The live demo site (`publish-live-demo`) |
| 3 | `add-docking` | 10 of 10 | Planned; snap and connect-only modes, policy-driven compatibility | Nothing |
| 4 | `fix-safari-clipboard` | 16 of 16 | Planned; hidden clipboard proxy for WebKit | Owner decision on scope; needs a real Safari for the manual checklist |
| 5 | `add-host-integration-checks` | 25 of 25 | Planned; verification of host-facing behavior, then fixes for gaps | Nothing |
| 6 | `cache-picking-polylines` | 9 of 9 | Planned; measure first, cache only if the numbers justify it | Owner decision on thresholds |
| 7 | `close-archive-gaps` | 19 of 19 | Planned; sentences and scenarios in existing specs | Task 3.3 needs a named reference machine and memory ceiling |
| 8 | `add-keyboard-navigation` | 15 of 15 | Proposed | Owner approval: it widens the settled "keyboard shortcuts only" accessibility decision (tasks 0.1 and 0.2) |

Reasoning for the order: the live demo site and the demo gallery the owner asked for (1, 2),
then the user-visible gesture the specs already require (3), then browser and host
verification (4, 5), then measured or documentation work (6, 7), then the change that needs
a product decision first (8).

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
- Easier editing of orthogonal wires. Seen: dragging an end segment leaves the part under the
  pointer in place and adds a loop further along; moving a node after a manual edit can fold
  the wire back or through its own node. Also: unedited segments shift and bends pile up,
  editing needs a selection first, the handles are confusing, and reset is hard to find.
  Near an end of a selected wire, a route handle wins over pulling the end off (the hover cue
  now agrees, since 0.4.0); whether that is the right order is part of this. Needs
  discussion with the owner before a proposal.
- Connection kind follows the port's `typeKey` unless the connection rules set one; a kind
  with nothing registered uses the `"default"` painter and route editor. The demo then shows
  pipe against signal wires instead of the made-up delayed link. Needs discussion with the
  owner before a proposal.
- Taking a member out of a group by touch: a double press and hold on a member, then drag, to
  leave the group (touch has no modifier key). Idea from the owner; needs a decision.
- Port-aligned snapping (owner's idea; may replace or complement grid snapping): while a node
  is dragged, snap it so a side port lines up horizontally with a port on another node it
  connects to or is near, giving straight horizontal wires; a top or bottom port lines up
  vertically. The proposal decides which ports count (connected only, or nearby), the snap
  distance in screen pixels, a visual guide line, and how it combines with grid snapping and
  the Alt override.
- A read-only list of history entries on the model. Found by the gallery's undo stack demo:
  today only the next undo and redo labels are readable, so a host rebuilds the list from
  events.
- Host labels for the history entries of built-in gestures. Their labels are generic ("Move",
  "Connect"); the gallery's first demo writes longer ones from each change's patch.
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
