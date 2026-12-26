# Design

## Ask the index instead of caching per node

The scene layer built a set of connected ports per visible node in every frame. A cache per
node would need a rule for when it is stale. The model already keeps the connections of each
port in an index and drops a port's entry with its last connection, so one lookup answers the
question, allocates nothing and is never stale.

## One wire painter

The fallback painter was a second copy of the preset with two extra dots. It is now the preset
painter itself, so the two cannot differ again. Between the zoom that hides the ports (0.25)
and the overview (0.15) the dots were visible as small thickenings; they are gone there too.

## Reuse the last search while panning (not built yet)

Headless timing of the search for a mid-zoom view of 10,000 nodes (about 2,400 entities,
1.9 ms in total):

| Part | ms |
| --- | --- |
| Walk the tree and collect keys | 0.56 |
| Look each key up | 0.38 |
| Drop repeated pieces of a wire | 0.46 |
| Exact test, sort, build the list | 0.3 |
| The painter looks each entity up again | 0.15 |

Making single parts faster gains little. Instead, search an area somewhat larger than the view
and keep the sorted answer; while the next view lies inside that area and the index has not
changed, only the exact test runs. The cache of the whole-graph view is the same idea with an
area that holds everything, so one mechanism replaces both.

To settle while building:

- Several views can share one scene, so the kept answer belongs to the view, not the scene.
- Small searches (snapping, the marquee, nearby ports) keep going to the index.
- Zooming out leaves the kept area often: the margin must not make that slower than today.
