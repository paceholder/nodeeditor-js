# Tasks

## 1. Workflow

- [x] 1.1 Add `.github/workflows/pages.yml`: build the demo site (`npm run demo:site`, for now the plain JavaScript demo) on a push to `main` or a manual run, upload `demo-dist/`, deploy with least access; extend `scripts/workflows.test.ts` with tests named for the live demo site rule (pinned actions, least access, push to main)

## 2. Owner settings and first deploy

- [ ] 2.1 Enable GitHub Pages with the source "GitHub Actions"; verify the first run is green and the demo loads at `https://paceholder.github.io/nodeeditor-js/` without console errors
