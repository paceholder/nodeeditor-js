# Tasks

## 1. The option and the function

- [x] 1.1 Add `kindOf` to `DefaultPolicyOptions` and use it for the kind of the plan when the proposal has none; verify the tests in `default-policy.test.ts` named for the rules: the option's kind, the proposal's kind winning, no option giving `default`, the orientation of the arguments
- [x] 1.2 Add `kindFromSharedType` in its own file, export it from the core entry and the types with it; verify its test (equal types give the type, different types give `default`) and `src/view/entry-points.test.ts`
- [x] 1.3 Verify end to end that a connection made through a view or command with the option has the kind, so `typeOverrides` colours it; test in the existing connect tests

## 2. Words

- [x] 2.1 Write the option, the function and the colour per kind in `docs/guides/using-the-model.md` and `docs/guides/view.md`; verify by reading both pages
- [x] 2.2 Add the entry to `CHANGELOG.md` and update `openspec/backlog.md`; verify lint, typecheck, `npm test` and both browser suites exit with 0
- [ ] 2.3 Archive the change and sync the delta spec; verify `openspec/specs/connection-policy/spec.md` holds the requirement
