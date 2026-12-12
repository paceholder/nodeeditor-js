# Spec Delta

## ADDED Requirements

### Requirement: Port entries without direction
In format version 2 a port entry SHALL have `id` and `typeKey`, and MAY have `role`, `limit` (`"unlimited"` when absent), `label` and `placement`. `role` SHALL be a non-empty string; `placement` SHALL be a point or a side. A port entry with any other key, `direction` included, SHALL be rejected with an error at that key's path. A document of format version 1 SHALL load only through a migration registered by app code; otherwise it SHALL be refused as an unsupported version.

#### Scenario: Port with a role
- **WHEN** a version 2 snapshot has a port entry with role `output` and placement `{ "side": "right" }`
- **THEN** it loads and saves back unchanged

#### Scenario: Old direction key
- **WHEN** a version 2 snapshot has a port entry with `"direction": "input"`
- **THEN** validation fails with an error at that port's `direction` path and the model is unchanged

#### Scenario: Version 1 without a migration
- **WHEN** a version 1 document is loaded and app code registered no migration
- **THEN** loading fails with an unsupported-version error

## MODIFIED Requirements

### Requirement: One graph snapshot shape
The library SHALL define one plain-object, JSON-compatible graph snapshot shape holding a format version, ID high-water marks, ordered nodes with ordered ports, connections and assemblies, reference bindings, view geometry, groups, and persistent route constraints. It SHALL be used for snapshot-mode input, clipboard fragments, local save/load, and fixtures. The shape SHALL carry no dataflow meaning: a port's role is stored as an opaque key.

#### Scenario: Same shape everywhere
- **WHEN** a snapshot exported from a model is used as a clipboard fragment, saved as a file, and pushed through a snapshot-mode adapter
- **THEN** each path accepts it without conversion

#### Scenario: JSON round trip of the shape
- **WHEN** a snapshot is passed through JSON.stringify and JSON.parse
- **THEN** the result is deeply equal to the original snapshot
