# Tasks

## 1. Decide

- [ ] 1.1 Settle the vocabulary (question 1) and write the glossary entries for decoration and for interaction feedback
- [ ] 1.2 Settle how nodes and wires relate (question 2)
- [ ] 1.3 Settle positions on a wire (question 3), including the painted bounds of a label
- [ ] 1.4 Settle how the arrow end is named (question 4) and update the dataflow docs that say `arrowhead: true` follows the drawing order
- [ ] 1.5 Settle where decorations are injected (question 5)

## 2. Specify

- [ ] 2.1 Write the delta specs from the decisions (routing "Decorations without policy", the places that describe selection and the padlock); verify `openspec validate consolidate-decorations --strict`

## 3. Build

- [ ] 3.1 Adopt, change or drop the shelved design; implement what was decided with tests named for the rules
- [ ] 3.2 Move the wording of the glossary, the view guide, the architecture page and the code comments to the new vocabulary
- [ ] 3.3 The demo of decorations and built-in feedback, with a light and a dark thumbnail

## 4. Finish

- [ ] 4.1 Changelog, backlog, archive
