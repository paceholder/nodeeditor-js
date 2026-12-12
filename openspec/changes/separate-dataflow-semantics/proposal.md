# Proposal

## Why

The library is a general-purpose node editor: schematics, diagrams, workflows, dependency
graphs. It never moves or computes data. Yet its core speaks the language of dataflow. Every
port must say `input`, `output` or `undirected`; the default connection policy joins an output
to an input and turns the connection round so `from` is the output; a new input takes one
connection and an output many; the geometry presets put inputs on the left and outputs on the
right; the snapshot format checks `direction`; a refusal has the code `direction-mismatch`.

In a general editor a port can sit on any side and its meaning belongs to the app. Ports are
already placed by a free point with an optional normal, and the specs already say direction is
not taken from position. "Input" and "output" therefore promise a semantics the core does not
provide, and they leak into geometry and limits where they do not belong. The owner asked for
the core editing capabilities to be split from the dataflow semantics, with dataflow as an
optional layer on top.

## What Changes

The recommended option (option B with D in `design.md`; the other options and their trade-offs
are there too):

- **BREAKING** A port has an optional, open `role` key instead of the required `direction`.
  The model stores it and never interprets it; only a connection policy reads it. The type
  `PortDirection` goes away.
- **BREAKING** A port created without a limit is unlimited, whatever its role (today an input
  gets one).
- A port placement is either a point (as today) or a side of the body (`left`, `right`, `top`,
  `bottom`). Ports that name a side share it evenly in model order. Geometry presets never read
  the role: a port without a placement gets its default anchor from model order alone.
  **BREAKING** for apps whose nodes relied on inputs going left and outputs going right.
- **BREAKING** The default connection policy is generic: equal type keys, no self-loop, no
  duplicate (in either order), attachment limits. It takes optional role rules (pairs of roles
  that may meet; a proposal drawn the other way round is turned round). The rejection code
  `direction-mismatch` becomes `role-mismatch`.
- A new optional entry point `@paceholder/nodeeditor-js/dataflow` holds the dataflow layer:
  a policy preset (output to input, ports without a role among themselves) and port helpers
  (`inputPort`, `outputPort`) that set the role, a limit of one for inputs, and a side.
  It depends on the core entry point only, and nothing in core, view or react imports it.
- **BREAKING** Snapshot format version 2: a port entry has an optional `role` and no
  `direction`; `placement` may name a side. Version 1 files are refused unless the app
  registers a migration. No aliases are kept; the library is before 1.0.0, so this ships in a
  minor version.

Requirements this change refines, by title: "Independent port properties", "Attachment
limits" (default), "Replaceable connection policy", "Default directed preset" (moves to the
dataflow entry), "Default undirected preset" (becomes the generic default), "Refusal reasons in
words", "Connection identity independent of presentation", "Node geometry contract", "One
graph snapshot shape", "ESM package with typed entry points", "Examples".

## Out of scope

- Moving, computing or scheduling values along connections. The library still never does it,
  with or without the dataflow entry.
- Composite ports and their member roles; this change does not build them.
- Arrow markers at connection ends (a path painter decoration, queued in the backlog).
- Connection kind derived from type keys (a separate idea in the backlog).
- A shipped migration for version 1 files (an open question in `design.md`).

## Capabilities

### New Capabilities

- `dataflow`: the optional dataflow entry point, its policy preset and its port helpers.

### Modified Capabilities

- `ports`: role instead of direction; default limit.
- `connection-policy`: generic default policy with role rules; the directed preset leaves core.
- `geometry`: side placement; default anchors without roles.
- `serialization`: port entry of format version 2.
- `packaging`: a fifth entry point; the examples requirement loses the word undirected.

## Impact

- `src/core`: about 20 source files and 40 test files (records, validation, patches, node
  types, commands, default policy, commit revalidation, delegated intents, snapshot parse,
  write and diff, geometry presets, scene updates, exports).
- `src/view`: the list of policy rejection codes in `interact/commands/rejection-events.ts`.
- New `src/dataflow/`, a row in the layer table of `src/architecture.test.ts`, a fifth entry
  in `package.json` exports, `tsup.config.ts` and the repository checks over entry points.
- `demos/` (15 files), `bench/fixtures`, `README.md`, the glossary, `format.md`,
  `geometry.md`, the model and synced-model guides, `architecture.md`, CHANGELOG.
- The guide tasks of `rework-documentation` should wait for this decision (see `design.md`).
