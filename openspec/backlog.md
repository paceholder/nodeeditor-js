# Backlog

Ranked list of open changes and queued ideas. Each change name links to its proposal
under `openspec/changes/`; an idea gets a proposal before work starts. Update this list whenever a
change is proposed, reprioritized, finished or archived.

## Open changes

| # | Change | Open tasks | Next step |
| - | ------ | ---------- | --------- |
| 1 | [`add-demo-gallery`](changes/add-demo-gallery/proposal.md) | 5 of 13 | Demos 5–8, then the README picture |
| 2 | [`add-docking`](changes/add-docking/proposal.md) | 10 of 10 | Ready to start |
| 3 | [`fix-safari-clipboard`](changes/fix-safari-clipboard/proposal.md) | 16 of 16 | Owner decides the scope; needs a real Safari |
| 4 | [`add-host-integration-checks`](changes/add-host-integration-checks/proposal.md) | 25 of 25 | Ready to start |
| 5 | [`cache-picking-polylines`](changes/cache-picking-polylines/proposal.md) | 9 of 9 | Owner decides the thresholds |
| 6 | [`close-archive-gaps`](changes/close-archive-gaps/proposal.md) | 19 of 19 | Needs a reference machine and memory ceiling |
| 7 | [`add-keyboard-navigation`](changes/add-keyboard-navigation/proposal.md) | 15 of 15 | Owner approval (widens the accessibility decision) |

## Ideas

Roughly in order; each needs a proposal first.

1. Library fixes found by the gallery: a default icon tint, `NodeOverlay` blocking node drags,
   refusal reasons naming port IDs, a validator refusal drawn as a padlock (see the gallery
   change's `notes.md`)
2. Research: three styling tiers (global, node type, single node) and harmonizing them with
   QtNodes
3. Port-aligned snapping
4. Optional WebGL bulk layer for wires, port dots and overview shapes; Canvas2D keeps text and
   host painters (mid-zoom frame drop; no Canvas2D port batching meanwhile)
5. Optional WebGL bulk layer for wires, port dots and overview shapes
6. Easier editing of orthogonal wires (needs discussion)
7. Connection kind from the port's `typeKey` (needs discussion)
8. A read-only list of history entries, and host labels for gesture history entries
9. Dropping content from outside the editor
10. Leaving a group by touch (owner's idea, needs a decision)
11. HTML node content for small graphs (needs a scope decision)
12. Icon cache memory outside the budget
13. Split the files over the size rule
14. Waypoints on connections
15. Wire jumps at crossings
16. Obstacle avoidance in routing
17. Replace node, keeping compatible connections
18. Alignment guides while moving
19. Animation hook
20. Minimap
21. Firefox and Safari verification

## Housekeeping

- Repository settings: release environment reviewers, branch protection, private
  vulnerability reporting.
- Side branches to rebuild or drop: `research-*`, `host-plain-language`.
