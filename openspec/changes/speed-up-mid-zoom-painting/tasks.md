# Tasks

## 1. Repeated work and hidden drawing

- [x] 1.1 Add `isPortConnected` to the reader and use it while painting ports; verify by tests that painting a node with 200 ports asks for no connection list, and that the staged and the hiding reader answer correctly
- [x] 1.2 Save the canvas state a second time only for nodes with something drawn over them; verify by a test that counts the saves of a plain and a selected node
- [x] 1.3 Use the preset painter for connection kinds without one; verify by a test that both stroke one line and fill nothing
- [x] 1.4 Measure each step against the build before it and record the numbers in `notes.md`

## 2. Search reuse while panning

- [ ] 2.1 Settle the open points of the design, build it, and verify the scenarios of the search reuse rule against a brute-force reference over seeded pans, zooms and edits
- [ ] 2.2 Measure pan, zoom out and drag at mid zoom against the build before it; keep it only if the pan gains and the others do not lose

## 3. Finish

- [ ] 3.1 Repeat the full scale sweep on an idle machine and update the README tables; decide with the owner whether batched port dots or the painter opt-out are still needed
