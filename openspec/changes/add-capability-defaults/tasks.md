# Tasks

## 1. Capability defaults

- [x] 1.1 Add `capabilityDefaults` to the shared model settings and the `CapabilityDefaults` type, read it through `CapabilityContext.modelDefaults()` as the layer above the library default in `resolveCapability` (D2); verify `resolve.test.ts` named for the model-wide capability defaults rule: default alone, a type override wins, a record override wins, the host policy wins, read-only wins, an action nobody decides stays allowed and resize stays denied by the library default
- [x] 1.2 Validate the option: unknown action keys are refused with a clear message, while `create` is accepted only here; verify that a record or a snapshot carrying `capabilities.create` is still refused as today (`parse-fields` tests unchanged and passing) and a test of the option's validation

## 2. Creation switch

- [ ] 2.1 Read `capabilityDefaults.create` in `planCreateNode` and in the fragment type check before the delegation branch, with the type's `creatable` winning (D3, D5); verify `create-node.test.ts` and the fragment tests named for the rule of refusing creation for the whole model: create, paste and duplicate refused with `not-creatable`, a `creatable: true` type exempt, the delegate not called, and the command reported unavailable by `can`
- [ ] 2.2 Check the snapshot model: a delegated paste is refused before the callback and a pushed snapshot still adds a node; verify with a test in the snapshot adapter suite named for the same rule and the pushed-snapshot scenario

## 3. View, docs and gates

- [ ] 3.1 Browser test: with `create: false` the context menu's paste and duplicate entries are disabled and show the reason; verify `npm run test:browser`
- [ ] 3.2 Document the option in `docs/guide-host-authority.md` (a host without resize or creation, the precedence list, why `readOnly` is separate, an example palette type with `creatable: true`) and add a `CHANGELOG.md` line; check `scripts/public-surface.test.ts` for a new name
- [ ] 3.3 Run `npm run typecheck`, `npm test`, `npm run test:browser`, `npm run lint`, `openspec validate add-capability-defaults --strict`; add the row to `openspec/backlog.md` and remove P1 from the ideas line
