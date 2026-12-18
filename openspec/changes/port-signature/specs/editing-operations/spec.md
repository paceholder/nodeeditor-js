## MODIFIED Requirements

### Requirement: Explicit external-reference handling on paste
When a pasted fragment contains connections or references to entities outside the fragment, paste SHALL handle each explicitly by excluding it, preserving it with app approval, or requesting resolution. Copying a view of a source SHALL NOT silently duplicate the source. Exclusion SHALL be the default. When the app approves preserving external connections, each one SHALL be re-created to the same outside endpoint when that endpoint still exists and the connection policy accepts it, and is otherwise excluded and reported with its reason.

#### Scenario: External connection excluded by default
- **WHEN** a node connected to an unselected neighbor is copied and pasted with default options
- **THEN** the pasted node has no connection to the neighbor and the paste result reports the excluded connection

#### Scenario: External connection preserved with app approval
- **WHEN** a node whose port is connected to a port of an unselected neighbor is duplicated with external connections approved for preservation, and the policy allows another connection on the neighbor's port
- **THEN** the copy's port is connected to the same neighbor port by a new connection, in the same history entry as the duplicate

#### Scenario: Preserved connection unavailable
- **WHEN** external connections are approved for preservation but the outside endpoint no longer exists in the target graph
- **THEN** the paste succeeds without that connection and reports it as excluded with a reason
