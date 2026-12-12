# Tasks

## 0. Decision

- [ ] 0.1 Owner picks the option and answers the open questions in `design.md`; update proposal, design and spec deltas to match (verification: `openspec validate separate-dataflow-semantics`)

## 1. Side placement (additive, nothing breaks)

- [ ] 1.1 `PortPlacement` gains the side form; record validation and snapshot parse and write accept it; card and image-symbol geometry spread side-placed ports in model order (verification: geometry tests named "ports that name a side share it evenly in model order"; `npm test`)

## 2. Role replaces direction in core and view

- [ ] 2.1 `PortRecord.role?` and `PortSpec.role?` replace `direction`; `PortDirection` and `defaultLimit` removed; limits default to unlimited; patch fields, `setPorts` keys, delegated create-fragment intents and the scene's geometry fields follow (verification: model and command tests named "a port without a limit is unlimited, whatever its role" and "a role change does not rebuild the node's geometry")
- [ ] 2.2 Default policy: generic checks, duplicates in either order, optional role rules with `role-mismatch`; commit revalidation uses `role-mismatch` for a wrongly ordered stored connection; the view's policy code list follows (verification: policy tests named after the "Generic default policy" and "Role rules" requirements; `npm run test:browser` for the connect preview)
- [ ] 2.3 Geometry presets place unplaced ports by model order only (verification: geometry tests named "default anchors ignore roles")
- [ ] 2.4 Snapshot format version 2: port entries with `role`, no `direction`; diff compares `role` (verification: serialization tests named after "Port entries without direction"; round-trip test)
- [ ] 2.5 Demos, bench fixtures and README move to role rules and explicit limits and sides, so typecheck stays green; CHANGELOG entry (verification: `npm run typecheck`, `npm run demo` gallery browser test)
- [ ] 2.6 Retired-names check gains `PortDirection` and `direction-mismatch`, with this change's folder added to the history exemptions (verification: `scripts/retired-names.test.ts`)

## 3. Dataflow entry point

- [ ] 3.1 `src/dataflow/` with `createDataflowPolicy`, `inputPort`, `outputPort` and their option types; a layer row in `src/architecture.test.ts` that lets it reach core only through `src/core/index.ts` and forbids core, view and react to import it (verification: dataflow tests carry the old directed scenarios by name; `src/architecture.test.ts`)
- [ ] 3.2 Package export, `tsup.config.ts` entry, public-surface ceiling with its reason, entry-point, tree-shake, built-output, package-contents, install and bundle-size checks (verification: `npm run build` and `npm test`)
- [ ] 3.3 Flow demos and README use the dataflow entry; diagram demos keep plain ports (verification: gallery browser test)

## 4. Docs

- [ ] 4.1 Glossary (port, role, side placement), `format.md`, `geometry.md`, the model and synced-model guides, a short dataflow section, `architecture.md` record table and `AGENTS.md` entry table; coordinate with the waiting tasks of `rework-documentation` (verification: docs checks in `npm test`)

## 5. Finish

- [ ] 5.1 Update the purpose lines of the `ports` and `connection-policy` specs when syncing; backlog; archive the change (verification: `openspec validate --specs`)
