# Backlog

Ranked list of open changes and queued ideas. Details live in each change under
`openspec/changes/`; an idea gets a proposal before work starts. Update this list whenever a
change is proposed, reprioritized, finished or archived.

## Open changes

| # | Change | Open tasks | Next step |
| - | ------ | ---------- | --------- |
| 1 | `add-demo-gallery` | 5 of 13 | Demos 5–8, then the README picture |
| 2 | `add-docking` | 10 of 10 | Ready to start |
| 3 | `fix-safari-clipboard` | 16 of 16 | Owner decides the scope; needs a real Safari |
| 4 | `add-host-integration-checks` | 25 of 25 | Ready to start |
| 5 | `cache-picking-polylines` | 9 of 9 | Owner decides the thresholds |
| 6 | `close-archive-gaps` | 19 of 19 | Needs a reference machine and memory ceiling |
| 7 | `add-keyboard-navigation` | 15 of 15 | Owner approval (widens the accessibility decision) |

## Ideas

Roughly in order; each needs a proposal first.

1. Library fixes found by the gallery: a default icon tint, `NodeOverlay` blocking node drags,
   refusal reasons naming port IDs, a validator refusal drawn as a padlock (see the gallery
   change's `notes.md`)
2. Research: three styling tiers (global, node type, single node) and harmonizing them with
   QtNodes
3. Port-aligned snapping
4. Optional WebGL bulk layer for wires, port dots and overview shapes
5. Easier editing of orthogonal wires (needs discussion)
6. Connection kind from the port's `typeKey` (needs discussion)
7. A read-only list of history entries, and host labels for gesture history entries
8. Dropping content from outside the editor
9. Leaving a group by touch (owner's idea, needs a decision)
10. HTML node content for small graphs (needs a scope decision)
11. Icon cache memory outside the budget
12. Split the files over the size rule
13. Waypoints on connections
14. Wire jumps at crossings
15. Obstacle avoidance in routing
16. Replace node, keeping compatible connections
17. Alignment guides while moving
18. Animation hook
19. Minimap
20. Firefox and Safari verification

## Housekeeping

- Repository settings: release environment reviewers, branch protection, private
  vulnerability reporting.
- Side branches to rebuild or drop: `research-*`, `host-plain-language`.
