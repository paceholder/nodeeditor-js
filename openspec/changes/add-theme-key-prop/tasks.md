# Tasks

## 1. The prop

- [x] 1.1 Add `themeKey` to the mount component and reread the theme after the commit when it changes; verify the browser test in `node-editor-options.browser.test.ts` named for the theme key rule: a changed key reads the properties again, an unchanged one does not, and the first one does not
- [x] 1.2 Say it in `docs/guides/react.md` (live props) and `docs/guides/theming.md`; verify by reading both pages
- [x] 1.3 Add the entry to `CHANGELOG.md` and update `openspec/backlog.md`; verify lint, typecheck, `npm test` and both browser suites exit with 0
- [ ] 1.4 Archive the change and sync the delta spec; verify `openspec/specs/react-integration/spec.md` holds the requirement
