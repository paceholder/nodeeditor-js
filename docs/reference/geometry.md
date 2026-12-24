# Geometry, spatial index and picking

Audience: contributors, and application developers who write geometry, routing or picking code.

This page answers where things are: the coordinate spaces, how a node's transform works,
how connections are routed, how the spatial index and the geometry scene are kept, and how
picking finds what is under the pointer.

Everything here lives in `src/core` and runs without a browser: no DOM, Canvas or `Path2D`
types. The view uses these contracts, so painting, bounds, anchors and picking can never
disagree about where something is.

## Coordinate spaces

This section answers which coordinate spaces exist and how they convert.

| Space      | Unit               | Origin                       | Used for                       |
| ---------- | ------------------ | ---------------------------- | ------------------------------ |
| `local`    | world units        | the node's **body center**   | outlines, hit shapes, anchors  |
| `world`    | world units        | document origin              | the only space the model stores |
| `viewport` | CSS pixels         | top-left of the view         | pointer input, DOM overlays    |
| `device`   | physical pixels    | top-left of the view         | canvas backing store           |

`Point<S>` and `Rect<S>` carry a phantom space brand, so the compiler rejects passing a
viewport point where a world point is expected. Persisted values are always world or
local values, never rounded screen positions.

`viewport = world * zoom + pan` and `device = viewport * dpr`. Page scroll and container
offsets are the view's job: it hands core viewport-relative points, so geometry stays
correct when the page layout or the display changes (see `clientToWorld` in
[the view guide](../guides/view.md)). Cursor-anchored zoom is `zoomAt`.

## One transform convention

This section answers how a node's local space maps to the world.

`Affine2` uses canvas `setTransform(a, b, c, d, e, f)` order:

```
x' = a*x + c*y + e
y' = b*x + d*y + f
```

A node maps local to world as `world = T(position) . R(quarterTurns) . M(mirrored)`:

1. Mirror (flip x) is applied first, about the local origin.
2. Rotate by `rotation` clockwise quarter turns (y points down).
3. Translate by the node's `position`.

The local origin is the body center, so `position` is the world location of the center and
rotation or mirroring never moves the node. Quarter turns use exact `0` and `+-1` matrix
entries, so four turns return a point bit-identical. Anchor normals use the linear part
only and stay unit length.

Angles follow the same rule (see [orientation](../glossary.md#orientation)): degrees,
clockwise as seen on screen, 0 to the right and 90 down. A quarter turn adds 90, and
mirroring turns an angle `a` into `180 - a` before the turn, exactly as the transform maps
the matching unit vector. The scene computes a port's world orientation from the degrees,
so whole numbers stay whole.

Bounds of a transformed rectangle are the axis-aligned box of its four corners
(`transformRect`).

`node-frame.ts` in `core/data` holds the same linear part, `L = R(rotation) . M(mirrored)`
(`frameVector`, `frameVectorInverse`), for planners and the capability validator, which
may not import `core/space`; a test asserts that both agree in all eight states.

### Mirrors in screen axes

This section answers how a mirror along a screen axis is stored. A mirror command flips the node about its centre along a **screen** axis. With
`world = R(r) . M(m)`, the horizontal screen flip `H` (left and right swap) satisfies
`H . R(r) = R(-r) . H`, and the vertical flip is `V = R(2) . H`:

| Command | New `mirrored` | New `rotation` |
| --- | --- | --- |
| mirror horizontal | `!m` | `(4 - r) mod 4` |
| mirror vertical | `!m` | `(6 - r) mod 4` |
| rotate +-1 | `m` | `(r +- 1) mod 4` |

A vertical mirror is therefore stored as a horizontal mirror plus a half turn: one update
op, no data-format change.

### Anchored resize

This section answers how a resize keeps one corner in place. Resizing from `size (w, h)` to `(w', h')` with the local point `fixed` (each coordinate
`-1`, `0` or `1`) kept in place moves the centre by

```
position' = position + L . ( -fixed.x * (w' - w) / 2 , -fixed.y * (h' - h) / 2 )
```

(`anchoredPosition`). The resize handle sits on the corner of the size box that is
bottom-right on screen: the four corners `(+-w/2, +-h/2)` go through `toWorld` and the
one with the largest `x + y` wins, unique for quarter turns. The tool resizes with the
diagonally opposite corner fixed. `GeometryScene.project(id, change)` builds the entry for
a hypothetical size and placement through the registered geometry, without touching the
index, so previews and commits use the same geometry.

## Supported ranges

This section answers which values are accepted and what happens to the rest.

| Quantity           | Range                          | Out of range                       |
| ------------------ | ------------------------------ | ---------------------------------- |
| World coordinate   | `|x|, |y| <= 1e7`              | `checkWorldPoint` rejects; record validation rejects node positions and route coordinates (`out-of-range`) |
| Node size          | width, height `<= 2e7`         | record validation rejects (`out-of-range`) |
| Zoom               | `1e-3 .. 1e3`                  | clamped by `clampZoom`/`createViewport` |
| Device pixel ratio | `0.1 .. 16`                    | `deviceMatrix` rejects             |
| Matrix determinant | `abs(det) >= 1e-12`            | `invert` returns `non-invertible`  |

Non-finite input is rejected with a `Rejection` (`non-finite`, `out-of-range`,
`non-invertible`). Zero-size rectangles, empty graphs, and coincident anchors are valid and
never produce NaN. Because record validation enforces the world range, no stored node can
push the scene's bounds to infinity. As a second line of defence the scene leaves out a
node or connection whose computed bounds are not finite (a custom geometry returning NaN,
say): it is neither painted nor hit, and the spatial indexes throw `MisuseError` for a
non-finite box, so one bad entry can never hide the others from queries.

## Node geometry

This section answers how a node's shape, bounds and port anchors are defined.

A `NodeGeometry` answers, in local space and independent of any painter: `bodyBounds`,
`hitShape`, `paintedBounds` (a superset of the body with label and shadow margins), and `anchors` (position, outward unit normal and, optionally, `orientation` in degrees, in model port order). It may
also declare a label drawn upright under the body's world box: `labelBelow` gives its height
and `labelWidth` its width, centred under the box and never narrower than it. The scene adds
the band to the painted bounds and a group's frame covers it. The
`GeometryRegistry` maps a node type key to a geometry and falls back to the placeholder
(a rectangle of the stored size with evenly spaced ports) for unknown types.

A geometry that reads node content, for example a body sized from the title, lists those
fields in `dependsOn` (`"title"`, `"status"`, `"payload"`, `"capabilities"`). The scene
then rebuilds the node, and its connections, when one of them changes. Without the
declaration only geometry fields (position, size, rotation, mirroring, type, ports)
rebuild a node, so an app with large payloads pays nothing for edits its geometry ignores.

An anchor's `orientation` and `normal` describe the same direction; presets set both. A
custom geometry may give only the normal, and the scene then reads the orientation from
it (rounded to a millionth of a degree, so an exact diagonal reads as 45). The scene's
world anchor has `normal` and `orientation` in world space, the orientation between 0 and
360 (a stored -45 reads as 315), or undefined for a zero normal.

A port's `placement` is `{ x, y, orientation? }`: `x` and `y` are fractions of the
unrotated body box, each between 0 and 1 (checked when a port is created or changed and
when a snapshot or a fragment is read), and `orientation` is any finite number of degrees.
Without an orientation the port faces out of the body edge nearest its point.

Hit shapes: rectangle, rounded rectangle, ellipse, polygon, each with exact containment
and distance.

Presets:

- **Image-symbol**: rectangular body (or an outline polygon given as fractions of the
  body box). Port anchors resolve in order: the port's durable `placement`, then the
  type-level `typePlacement`, then even distribution: the remaining ports alternate between
  the left and right sides in model order, starting on the left. No preset reads a port's
  signature. A placement with an `orientation` faces that way; without one the port faces
  out of the nearest body edge.
- **Card**: title bar, then port rows below it (horizontal) or ports along the top and
  bottom edges (vertical); painted bounds add a label margin, the hit shape does not.
  A port with a placement of its own sits at that point of the whole card, title bar
  included, with its orientation. Every other port goes to the side that the option
  `sideOf(port, index)` names (`"left"`, `"right"`, `"top"` or `"bottom"`); it receives the
  whole port record and the port's index in the node's port list, so an app can decide
  from the signature. The ports it leaves out (it returns `undefined`, or there is no
  `sideOf`) alternate between the two sides of the layout in model order, starting on the
  left (or top), counting only those ports. The ports of a side keep model order: on the
  left and right they sit in rows `rowPitch` apart below the title bar, so stretching the
  card never moves them relative to each other; on the top and bottom they spread evenly
  along the edge.

  ```ts
  // Ports the app marks "in" in its own signature on the left, the others on the right.
  createCardGeometry({ sideOf: (port) => (port.signature === "in" ? "left" : "right") });
  ```

Anchors under resize: every preset computes anchors from the stored size, so a resize
moves them. Image-symbol placements are fractions of the body box, so edge ports stay on
their edge. Card rows in horizontal layout are a fixed distance below the top and clamp
to the bottom edge, so a card shorter than `titleHeight + rowPitch * rows` stacks its
lower ports on the bottom corner; declare that as the type's minimum height.

## Paths

This section answers how a connection's path is described and measured.

`PathGeometry` is a `line`, a `cubic` or a `polyline`, in world space, with bounds,
nearest point, distance, end tangents and a finiteness check. Every member has `p0` and
`p1`, so readers of the ends (decorations at a wire's end) need no switch.

- **Cubic**: exact bounds from the derivative roots; nearest point by 16-way subdivision
  plus Newton refinement. The Bezier builder puts control points at
  `anchor + normal * k`, `k = clamp(distance / 2, 20, 200)`.
- **Polyline** `{ p0, via, p1, radii? }`: interior vertices in order, and optionally an
  arc radius per interior vertex. `polylinePath(points, cornerRadius)` builds one and
  **fits** each radius so the arc's tangent length is at most half of each adjacent
  segment: neighbouring arcs never overlap, and a split at a segment midpoint never cuts
  an arc. The fitted radii are stored, not the requested one, so a piece of the path
  draws and picks exactly the arcs of the whole path. Arcs follow canvas `arcTo`
  semantics (tangent to both segments). Bounds are the vertex box (exact for sharp
  corners, and it contains rounded ones because arcs cut inside the corner). Nearest
  point and distance walk the straight parts and the arcs; `t` is the arc-length
  fraction. End tangents are the first and last non-zero segments; a fully coincident
  polyline reports +x. A polyline with no `via` behaves like a line.

The painted wire, the picked wire and the culled wire are the same geometry, rounded
corners included: a pointer 3 units inside a sharp corner of a radius-10 route
measures its distance to the arc, not to the corner point.

## Routing

This section answers how the two ends of a connection become a path.

A **router** turns the two ends of a connection into a path and an outcome:

```ts
interface RouteEnd { position; normal; body: Rect<"world"> | undefined } // body: the node's body box
interface ConnectionRouter { route(input: { first: RouteEnd; second: RouteEnd }): ConnectionRoute }
interface ConnectionRoute { path: PathGeometry; outcome: RouteOutcome }
interface RouteOutcome {
  status: "complete" | "provisional" | "unroutable";
  clearOf: "nothing" | "endpoint-nodes";
}
```

Routing is a pure, synchronous function of the two ends and the connection's stored
route constraints (`constraints`, empty when none). A router that does not use
constraints ignores them and omits `realized`; they stay in the model.

Three built-in routers, each made by a factory so an unused one is not bundled:
`createStraightRouter()`, `createBezierRouter()` and
`createOrthogonalRouter({ clearance = 20, cornerRadius = 0 })`.

A **router registry** maps a connection kind to a router, like the painter registries:
`createRouterRegistry({ default? })` with `get(kind)`, `defaultRouter`, `has`,
`register` (rejects `duplicate-type`), `replace` and `onChange(kind)`. A kind without a
registration uses the default router, which is Bezier unless the app passes another, so
an app that registers nothing gets Bezier wires. The geometry scene takes the registry as
`routers` and routes each connection with `routers.get(record.kind)` and both endpoint
nodes' body boxes. A registration change recomputes only the connections of that kind:
no patch, no model event, no history entry. A node move, rotation, mirror or
resize already rebuilds its incident connections, which is all an endpoint-only router
depends on.

### The orthogonal router

This section answers how the orthogonal router picks a route. No search grid and no state: a fixed list of about fifteen candidates is built from the
two ends, checked, and scored.

1. **Escape directions**. Each anchor normal is snapped to the nearer axis,
   horizontal on a tie (so a normal 30 degrees below +x leaves to the right). A zero or
   non-finite normal uses the outward side of the body box nearest the anchor (ties
   right, bottom, left, top); without a body, or with the anchor at the body centre, the
   dominant axis toward the other end, and +x when the ends coincide. A port's signature is
   never read.
2. **Escape points** `E = anchor + direction * clearance`. An anchor inside its body (a
   member's port when the end routes with its group's frame) is first moved along its
   direction to the body's edge, and the clearance counts from there; the anchor is joined
   back onto the finished path.
3. **Candidates**, in this family order:
   - *straight*: facing ports aligned within 1e-6 units, the second end ahead;
   - *L*: perpendicular escapes whose corner lies at least the clearance ahead of both;
   - *midpoint S*: facing ports, middle segment halfway between them (this is also how
     close facing ports work: 16 units apart with clearance 20, the middle segment is 8
     from each port);
   - *escape connectors*: `p0, E0, ..., E1, p1` with one corner, or a middle segment at a
     coordinate from a fixed set: either escape point's coordinate (the U shapes), their
     midpoint, the middle of the gap between the two bodies when it is wider than twice
     the clearance, and just outside the union of both bodies on each side (around
     above, below, left or right).
   Each candidate is simplified: repeated points dropped, straight-through vertices
   merged.
4. **Validity**. A candidate leaves along the first end's escape direction,
   enters along the reverse of the second end's, never turns back on itself, and no segment
   crosses the open interior of either endpoint body, except that the first segment is
   exempt from the first end's body and the last from the second end's body (a port may sit inside
   its own body box). For a connection to the same node both exemptions apply to it.
5. **Choice**: fewest bends, then shortest, then family order, then the corners ordered
   by `(y, x)` compared in turn, which puts a route above before one below and left
   before right. Candidates are ranked first and checked in that order, so usually only
   one or two are checked.
6. **Fallback**: with no valid candidate (for example overlapping endpoint
   nodes) the best candidate by the same keys is drawn anyway, reported `unroutable` and
   clear of `nothing`. The model is untouched.
7. **Corners**: the vertex list goes through `polylinePath(points, cornerRadius)`.

```mermaid
flowchart LR
  ends["two ends<br/>anchor, normal, body"] --> esc["escape directions<br/>(snap, fallback)"]
  esc --> cand["~15 candidates<br/>straight, L, S, connectors"]
  cand --> rank["rank: bends, length,<br/>family, corners"]
  rank --> check{"first valid?"}
  check -- yes --> ok["polylinePath<br/>complete, endpoint-nodes"]
  check -- "none" --> fb["best candidate<br/>unroutable, nothing"]
```

The two ends are put in a canonical order before routing and the result is reversed back,
so swapping the first and second end gives exactly the same vertices in reverse:
a connection does not change shape with the stored end order.

#### Pinned segments

This section answers how the orthogonal router follows segments the user pinned. A
connection may carry `route`: an ordered list (from the first end to the second) of
`{ kind: "segment", orientation, at }`, a horizontal segment at world y or a vertical one
at world x. With no pins the router above is unchanged. With pins it skips the candidate
families and builds one path deterministically (`orthogonal-pins.ts`):

1. Escape points and directions as above; the ends go into the canonical order and the
   pin list is reversed with them, so end order does not matter.
2. The path is `p0, e0`, the pins in order, `e1, p1`. The stub `p0 -> e0` is fixed; the
   segment after it may continue along the escape direction or turn, never reverse, and
   the segment before `e1` must arrive along the reverse of the target escape.
3. Walking from `e0`, a vertical pin at `x = a` is reached by a horizontal move to
   `(a, y)`, a horizontal pin by a vertical move. When that move would run backwards
   along the current direction, or two pins of the same orientation follow each other, a
   free perpendicular segment is inserted first, at the midpoint between the current
   coordinate and the next fixed one (offset by the clearance when they coincide). The
   next fixed coordinate of each orientation is computed for every pin in one backward
   pass, so the walk is linear in the number of pins (a route holds at most 256).
4. Collinear points merge, and `realized[k]` records which segment of
   `polylineVertices(path)` lies on pin `k` (-1 when a degenerate pin collapsed).

The outcome is `complete`; `clearOf` is `endpoint-nodes` when no segment crosses the open
interior of either end body and `nothing` otherwise: a pinned route that crosses its own
nodes is the user's choice and is drawn as such. A pin on a stub's own line is realized by
that stub. A pin on the first or last segment's line away from the stub gives a step
after the stub, so alternating pins reproduce any orthogonal staircase exactly. Editing the
pins is the view's job
([route editors](../guides/view.md#route-editors-shaping-a-wire-segment-by-segment)).

**Obstacles.** Only the two endpoint nodes are obstacles. A wire may cross an unrelated
node, and its outcome says so: an orthogonal route is clear of `endpoint-nodes`, never of
all nodes. There are no jumps at crossings.

### Segment-indexed paths

This section answers why a long wire is indexed as several pieces. A long wire's bounding box is mostly empty space: a cubic from the left edge of the graph
to the right edge has a box covering half the world, although its stroke touches only a
thin band. If the index held one box per wire, every pick and every culling query anywhere
in that box would return the wire, and zoomed out almost every query returns almost every
wire. So a path is indexed as **pieces**:

- `pieceCount(path)`: a line is one piece; a cubic gets `ceil(L / 800)` pieces, clamped to
  1..12, where `L` is the control-polygon length in world units (an upper bound of the
  arc length). Short wires stay one entry; on the large benchmark graph (`bench/`) the
  index grows by about 1.5x.
- A polyline shorter than 800 units (its vertex length) is **one piece**, like a short
  cubic. A longer one is split at the midpoints of its interior segments, so **each
  piece holds one corner** with its arc and the half segments on either side; a segment
  longer than 800 units is also split at equal steps, moved outside any arc. Above 12
  pieces, consecutive pieces merge into evenly sized groups. Either way every corner
  lies whole inside one piece. Pieces are polylines carrying the fitted radii of their
  corners, so distances on a piece are exact; the box of a piece is its vertex box. A
  long L-shaped wire's overall box is mostly empty, and per-corner boxes stay tight
  around the stroke; for a short wire the extra index entries cost more than its loose
  box saves, and picking stays exact anyway because the box only narrows the
  candidates. With every wire of the large benchmark graph orthogonal the index holds
  about 29k pieces (35k for Bezier); splitting every polyline per corner would give about
  60k and a scene build 2.4x the Bezier one.
- `splitPath(path)` splits at equal parameter steps with de Casteljau subdivision, so each
  piece is an exact cubic with its own control points. By the convex hull property the box
  around a piece's four control points contains that piece, and the union of the piece
  boxes contains the whole path.
- The geometry scene indexes piece `i` of connection `c` under the key `c:<id>#<i>`, each
  box grown by the painted margin (the stroke width). Decorations need no margin here: the
  view grows the rectangle it culls with by the largest reach of a decoration painter.

```mermaid
flowchart LR
  path["cubic wire<br/>(one painted path)"] --> split["splitPath: de Casteljau<br/>at t = 0, 1/k, 2/k, ..."]
  split --> p0["piece 0<br/>control box"]
  split --> p1["piece 1<br/>control box"]
  split --> p2["piece k-1<br/>control box"]
  p0 & p1 & p2 --> index["AABB tree<br/>one key per piece"]
```

The wire is still one entity everywhere else: it is painted once, picked as one
connection, and a query returns it once (the first matching piece wins, no set needed).

## Spatial index

This section answers how entries are found by area. `SpatialIndex<K>` supports insert, update, remove, rectangle query and point query with
boundary-inclusive intersection. `createAabbTree` is the default (fat boxes, rotation
balancing, O(1) update inside the fat box); `createBruteForceIndex` is the test reference.
A fat box that has become more than twice the size a fresh one would have (an entry that
shrank a lot) is re-fitted on the next update, so it does not keep matching queries far
from the entry.
Result order is unspecified; callers sort keys with `sortKeys` (code-unit comparison).

## Geometry scene

This section answers how geometry is kept current as the model changes.
`createGeometryScene(model)` is a derived cache of node transforms, world bounds, anchors,
and connection paths. It follows `change` events: a moved node recomputes itself and its
incident connections only; z-order and other record-only changes (content fields the
geometry did not declare in `dependsOn`) recompute nothing;
`reset` rebuilds everything. `queryRect` returns culling sets by painted bounds in paint
order (layers bottom to top, default `connection, node, port`; nodes by `(z, seq)`).

The whole pipeline, from a committed change to the two consumers. Solid arrows are the
incremental path a typical edit takes; the split of a wire into pieces is drawn in
[Segment-indexed paths](#segment-indexed-paths) above.

```mermaid
flowchart LR
  change["change event<br/>(committed patch)"] --> touched{"what did<br/>it touch?"}
  touched -- "node position, size,<br/>rotation, ports" --> ng["node geometry<br/>transform, bounds, anchors"]
  touched -- "z or other<br/>record fields" --> rec["refresh cached record<br/>(no geometry work)"]
  touched -- "connection op" --> cp
  reset["reset event"] -.-> all["rebuild every entry"]
  ng -- "incident wires only" --> cp["connection paths<br/>(splitPath into pieces)"]
  ng --> idx["scene index (AABB tree)<br/>n:#lt;id#gt; per node<br/>c:#lt;id#gt;#35;#lt;i#gt; per wire piece"]
  cp --> idx
  all -.-> idx
  idx --> q["queryRect<br/>painting, culling"]
  idx --> p["pick / pickAt<br/>pointer"]
  idx -- "every write bumps version" --> cache["fit-all cache<br/>keyed by index version"]
  q -. "rect contains the whole extent" .-> cache
```

The scene is an explicit cache that listens to the same `change` events as every other
observer, which is why it can be built and tested in Node.

For a path, the culling bounds are its margin-grown piece boxes: a path is drawn
when at least one piece box meets the view, and culled when none does, even if its overall
box overlaps the view. An S-curve that passes beside the viewport, with its box reaching
into it, is therefore not painted. This never drops a visible stroke, because the piece
boxes together contain the whole stroke.

A query that contains every indexed box (the fit-all viewport) returns the whole scene in
paint order. Its result is cached and keyed by a counter that every index write bumps, so
repeated fit-all frames (an overview pan) do not re-sort 30k entries; any edit, move or
z change invalidates it.

### Group frames

[Groups](../guides/groups.md) are few compared with nodes, so they are not in the spatial
index. The scene keeps one entry per group (`scene.group(id)`, `scene.groups(rect?)`) with
its frame (the members' bodies with the label under each, the paths of the wires between
members, and the padding on every side) and its title strip
(a band centred on the frame's top edge), in document order. Frames are built before
routes: a connection with one end in a group and the other outside it carries the frame in
that route end's `frame` field (`exitFrame`), and a changed frame reroutes those connections.
Only the orthogonal router reads the field. A group stores no rectangle of its own, so a frame follows its members.

A preview that draws a group as it will be after a gesture builds the frame with the scene's
own rule, `membersFrame(members, source, metrics)`, where `source` gives the members'
entries and the wires' paths as the gesture shows them, and moves a dragged node's entry
with `translateNodeEntry(entry, dx, dy)`, which moves every world box of it. A frame
therefore looks the same while its members are dragged and after the drop.

## Picking

This section answers how the entity under the pointer is found.

`scene.pick(worldPoint, { zoom, tolerancePx?, order?, ports?, groups? })`:

1. Broad phase: a point query with radius `max(tolerancePx, largest capture radius) / zoom`.
   It returns node entries and connection *pieces*.
2. Precise phase: port capture distance, node hit shape (the point mapped to local space),
   and path distance. Path distance is measured only on the returned pieces; a connection
   is a hit as soon as one of its pieces is within tolerance, and its other pieces are
   skipped. A long wire whose overall box contains the
   point but whose pieces do not costs no distance computation at all.
3. Tolerances are CSS pixels, divided by zoom, so they never scale with graph zoom. Port
   capture radius defaults to 12 CSS pixels, a target 24 across.
4. Candidates are ordered by interactive layer (default: reverse of the paint layer order,
   so `port`, `node`, `connection`), then paint order descending, then nearest port, then
   ID. The app can change the order per scene (`zOrder`) or per call (`order`).
5. Group frames come last, after every other candidate, whatever the order says, topmost
   frame first.

While ports directly follow nodes in the layer order (the default), a node covers the ports
of the nodes painted beneath it: a port whose center lies strictly inside such a node is
not a candidate. A center on the edge still is. `scene.nodesCoverPorts` says whether the
rule applies, and the scene painter follows it.

The scene option `raised` names nodes drawn above all others, whatever their `z`, keeping
their order among themselves; `queryRect`, `pick` and the covering rule all follow it. The
view raises the selected nodes, so a node dropped onto others stays usable until it is
deselected. Nothing is stored in the document.

`ports: false` (default `true`) leaves ports out: capture radii no longer widen the broad
phase and no port candidate is returned, so a point on a port anchor yields the node under
it. The view passes `ports: false` while ports are hidden below the theme's
`lodHidePortsBelow` (see the view guide), so picking matches what is painted.

`groups: false` (default `true`) leaves group frames out. `groupIcons: false` (default
`true`) leaves out only the pin and padlock boxes, so a point on them yields the title strip;
the view passes it while it hides those icons (with the port labels or the ports).

Hits are `{ kind: "port", nodeId, portId }`, `{ kind: "node", nodeId }`,
`{ kind: "connection", connectionId }`, or `{ kind: "group", groupId, part }`, where `part`
is the frame's `lock` (padlock), `pin`, `title` strip or `border`, never its interior. The
`member` field of a connection hit is reserved for bundled paths.

### Why two steps

This section answers why picking a wire is cheap and the same at every zoom.

- **Rough step: curve pieces in the index.** Each wire contributes several small boxes
  that follow the curve, so a query near the pointer or a view rectangle returns only the
  wires that actually pass nearby.
- **Exact step: curve distance on the nearby pieces.** The picker does not build a stroked
  outline and test containment. It computes the distance from the point to each returned
  piece (subdivision plus a Newton step) and compares it with the tolerance. For 20k wires
  that is cheaper than stroking paths, and the tolerance stays a number in CSS pixels
  (divided by the zoom), so a wire is as easy to hit at 10% zoom as at 400%.

Previous: [Format](format.md) | Next: [Design choices](../concepts/design-choices.md)
