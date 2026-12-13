# documentation Specification

## Purpose

How the project's documentation is organised, so a newcomer can read it in order and every
term has one meaning.

## Requirements

### Requirement: Reading order and page headers

The documentation SHALL have one index page that lists every page in the order a newcomer
should read it, from what the library is, through the vocabulary, where the code runs and how
data flows, to the guides. Every page SHALL begin with who it is for, and SHALL end with a
navigation line "Previous" and "Next" that follows the index's order (the first page has no
Previous, the last no Next). Pages SHALL sit in folders by kind: concepts, guides, reference
and contributing. Relative links SHALL resolve to existing files and headings.

#### Scenario: A page without its audience line or navigation
- **WHEN** a page in the documentation folder lacks its audience line or its navigation line
- **THEN** the repository check fails and names the page

#### Scenario: Navigation that differs from the index
- **WHEN** a page's Previous or Next link is not the neighbour the index lists
- **THEN** the repository check fails and names the page

#### Scenario: A broken link
- **WHEN** a relative link or heading anchor in a page points to nothing
- **THEN** the repository check fails and names the link

### Requirement: One meaning per word

The documentation SHALL define model, graph, document, snapshot, backend, app, sync,
displayed state, confirmed state and pending edit in one glossary page, and every other page SHALL use
those words only in that meaning, linking to the glossary on first use.

#### Scenario: A word used in two meanings
- **WHEN** a page uses "graph" for the object that runs commands, or "snapshot" for a live model
- **THEN** it is corrected to the glossary's word before the change is archived

### Requirement: Who talks to the server

The documentation SHALL state that the library runs in the page and never opens a network
connection, and that the app's own code is what talks to the backend: it hands the backend's
graph to the model and carries the model's edits to the backend. The chain backend, app code,
synced model, view SHALL be shown in that order. The deployment and communication
diagrams SHALL show this boundary.

#### Scenario: A synced model explained
- **WHEN** a reader opens the page on synced models
- **THEN** the first section shows which code runs where and which side calls which function

### Requirement: Required diagrams

The documentation SHALL include diagrams of where each part runs, of the two directions of
communication between app code and model, of the sequences for a local drag, a synced
drag, a refused edit and a sync that arrives while an edit waits, and of the main interfaces
and what holds what.

#### Scenario: A sequence for a refused edit
- **WHEN** a reader looks for what happens when the backend refuses an edit
- **THEN** a sequence diagram shows the edit shown at once, sent to the backend, refused, and the display returning to the confirmed state

### Requirement: Documentation stands on its own

The documentation SHALL describe this library without comparing it to QtNodes or to any other
library, and SHALL name QtNodes only as the inspiration in the README's introduction.

#### Scenario: A comparison in a page
- **WHEN** a documentation page other than the README compares the library with another one
- **THEN** the repository check fails and names the page

### Requirement: Current state only

Pages in the documentation folder SHALL describe the library as it is on the main branch.
Audit notes, coverage trackers, research logs, dated "last checked" lists and plans for
unbuilt features SHALL NOT be pages there: temporary notes live with their change, finished
history lives in the archive folder, and what is open lives in the backlog.

#### Scenario: A dated working list in a page
- **WHEN** a documentation page holds a "last checked on" or "audit ran on" line
- **THEN** the repository check fails and names the page

#### Scenario: A feature that is not built
- **WHEN** a page would describe a feature that does not exist yet
- **THEN** it appears only as a link to the backlog in the index's "not built yet" section
