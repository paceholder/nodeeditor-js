# Spec Delta

## Purpose

How the project's documentation is organised, so a newcomer can read it in order and every
term has one meaning.

## ADDED Requirements

### Requirement: Reading order and page headers

The documentation SHALL have one index page that lists every page in the order a newcomer
should read it, from what the library is, through the vocabulary, where the code runs and how
data flows, to the guides. Every page SHALL begin with who it is for, what to read before it
and what comes next, and its relative links SHALL resolve to existing files and headings.

#### Scenario: A page without a header
- **WHEN** a page in the documentation folder lacks its audience, prerequisites or next page
- **THEN** the repository check fails and names the page

#### Scenario: A broken link
- **WHEN** a relative link or heading anchor in a page points to nothing
- **THEN** the repository check fails and names the link

### Requirement: One meaning per word

The documentation SHALL define model, graph, document, snapshot, host, displayed state,
confirmed state, pending edit and push in one glossary page, and every other page SHALL use
those words only in that meaning, linking to the glossary on first use.

#### Scenario: A word used in two meanings
- **WHEN** a page uses "graph" for the object that runs commands, or "snapshot" for a live model
- **THEN** it is corrected to the glossary's word before the change is archived

### Requirement: Who talks to the server

The documentation SHALL state that the library runs in the page and never opens a network
connection, and that the host application's own code is what talks to a server: it hands data
to the model and carries the model's edits to the server. The deployment and communication
diagrams SHALL show this boundary.

#### Scenario: A host-owned model explained
- **WHEN** a reader opens the page on host-owned models
- **THEN** the first section shows which code runs where and which side calls which function

### Requirement: Required diagrams

The documentation SHALL include diagrams of where each part runs, of the two directions of
communication between host code and model, of the sequences for a local drag, a host-owned
drag, a refused edit and a push that arrives while an edit waits, and of the main interfaces
and what holds what.

#### Scenario: A sequence for a refused edit
- **WHEN** a reader looks for what happens when the host refuses an edit
- **THEN** a sequence diagram shows the edit shown at once, sent to the host, refused, and the display returning to the confirmed state
