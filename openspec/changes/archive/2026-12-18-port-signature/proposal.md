# Proposal

## Why

The library is a general node editor: schematics, diagrams, workflows, dependency graphs. It
never moves or computes data, yet its core speaks the language of dataflow. A port must say
`input`, `output` or `undirected`; the default policy joins an output to an input and turns the
connection round so that `from` is the output; an input takes one connection; the default anchors
put inputs left and outputs right; a connection has a `from` end and a `to` end.

In a general editor a port can sit on any side and its meaning belongs to the app. What a port
carries can also be more than one word: a domain, several variables, a sign convention, which end
of a pair it is. A closed set of three words cannot describe that, and a second field for every
new need would not either.

## What Changes

- **BREAKING** A port has an optional `signature` instead of `direction`: any JSON value chosen by
  the app, such as `"number"`, `"plus"` or `{ "end": "plus", "domain": "electrical" }`. The model
  stores, diffs, copies and undoes it and never reads inside. `PortDirection` goes away.
  `type` stays a plain string that the library reads (equal types, port look, wire kind).
- **BREAKING** The port field `typeKey` is renamed `type`, as a node has a `type`.
- A port can have a `name`, unique within its node (`plus`, `in1`), and the library finds a
  port by it. The id stays the identity.
- **BREAKING** A port created without a limit is unlimited.
- The default connection policy keeps the generic checks: different ports, equal types, no
  self-loop, no duplicate in either order, attachment limits, with the two existing switches.
  A new option `compatible(first, second)` decides whether two ports may meet, from both port records;
  when given, it replaces the equal-type check. Its reason becomes the rejection message,
  under one generic code `incompatible`. `direction-mismatch` goes away.
- **BREAKING** A connection has two ends, `ends: [first, second]`, in the order drawn. The order
  has no meaning to the library and no policy turns a connection round. `from` and `to` go away.
  A change to a port's `signature` re-checks its connections, as a change of `type` does.
- A port placement is a point on the node plus an optional `orientation` in degrees (the direction a
  wire leaves), replacing the `normal` vector. A port without a placement is placed by model order
  alone: ports alternate left and right, as undirected ports do today. The card takes an optional
  `sideOf(port, index)`, as the image-symbol preset already takes `typePlacement(port, index)`, so
  an app can place ports from their signatures without writing a geometry. A node with several
  inputs no longer gets them all on the left by default; an app gives them a placement or the rule.
- **BREAKING** Snapshot format version 2: port entries have `signature` and no `direction`; a
  connection has `ends`. Version 1 files are refused unless the app registers a migration.

## Out of scope

- Input and output ports, an output-to-input rule and any other dataflow meaning. The library
  ships none; an app writes its signature and its `compatible` function. A dataflow layer is a
  later idea in the backlog.
- Members and mappings stored on a connection (the `composite-signatures` capability). A plain
  signature is its opaque case; nothing here blocks it.
- Showing a problem on a wire, a minimum number of connections, arrow markers.

## Capabilities

### Modified Capabilities

- `ports`: a signature instead of a direction; the default limit.
- `connection-policy`: the generic default, `compatible`, neutral ends, no preset by direction.
- `geometry`: port orientation in degrees; default anchors from model order.
- `serialization`: port entries and connection ends of format version 2.
- `routing`: route constraints are listed from the first end to the second.

## Impact

`src/core` (records, validation, patches, node types, commands, default policy, commit
revalidation, delegated intents, snapshot parse, write and diff, geometry presets, routing,
scene updates, exports), the policy rejection codes in `src/view`, the demos and fixtures, and the
guides and reference pages that name `direction`, `from` or `to`.
