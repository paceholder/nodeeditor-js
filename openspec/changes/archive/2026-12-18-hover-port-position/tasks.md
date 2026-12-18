# Tasks

## 1. Hover rectangle of a port

- [x] 1.1 The hover tracker takes `portRect` and the event carries it for a port target; the view computes the square from the port's anchor and capture radius; verify the tracker test "a port wins over its node" (rectangle present) and the browser test "a port's event carries the square the pointer can pick, centred on the port"
- [x] 1.2 Update the hover paragraph of the view guide and add the changelog entry; verify lint, typecheck, `npm test` and both browser suites exit with 0
- [x] 1.3 Archive the change and sync the delta spec; verify `openspec/specs/interaction/spec.md` holds the scenario "Port rectangle in the payload"
