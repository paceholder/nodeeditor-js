## ADDED Requirements

### Requirement: Ports and connection ends in format version 2
In format version 2 a port entry SHALL have `id` and `type`, and MAY have `name`, `signature`, `limit` (`"unlimited"` when absent), `label` and `placement`; `placement` SHALL be a point with an optional `orientation` in degrees. A connection entry SHALL have `ends`, a list of two entries each naming a node and a port, in the order drawn. A port entry with any other key, `direction` included, and a connection entry with `from` or `to` SHALL be rejected with an error at that key's path.

#### Scenario: Port with a signature
- **WHEN** a version 2 snapshot has a port entry with signature `{ "end": "plus" }` and placement `{ "x": 1, "y": 0.5, "orientation": 0 }`
- **THEN** it loads and saves back unchanged

#### Scenario: Old direction key
- **WHEN** a version 2 snapshot has a port entry with `"direction": "input"`
- **THEN** validation fails with an error at that port's `direction` path and the model is unchanged

### Requirement: Placement values are checked
A placement fraction SHALL lie between 0 and 1 and an orientation SHALL be a finite number, on load and on creation.

#### Scenario: Pixel value in a placement
- **WHEN** a snapshot has a port placement with `x` equal to 40
- **THEN** validation fails with an error at that port's placement path

### Requirement: Signatures and old documents are checked on load
A signature SHALL be JSON-compatible and within the document limits for depth and size, and SHALL NOT carry keys that change an object's prototype. A document of format version 1 SHALL load only through a migration registered by app code; otherwise it SHALL be refused as an unsupported version.

#### Scenario: Oversized signature
- **WHEN** a snapshot has a port signature nested deeper than the limit
- **THEN** validation fails with an error at that signature's path

#### Scenario: Version 1 without a migration
- **WHEN** a version 1 document is loaded and app code registered no migration
- **THEN** loading fails with an unsupported-version error
