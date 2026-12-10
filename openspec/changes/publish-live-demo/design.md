# Design

## D1. Build from `main` on every push

The demo is built from `main`, not from release tags, so a merged feature can be tried at
once. The site says the demo shows `main`, which can be ahead of the version on npm. A
manual run (`workflow_dispatch`) redeploys without a commit. A pull request to `main` runs
only the build job, so a broken demo build shows before the merge.

## D2. Only what the deploy needs

The workflow has two jobs. `build` runs `npm ci` and `npm run demo:site` with read access
only, and uploads `demo-dist/` as the Pages artifact. `deploy` needs `pages: write` and
`id-token: write` and runs in the `github-pages` environment. Every action is pinned by full
commit with the version in a comment, like the other workflows. One deploy runs at a time;
a newer push waits instead of cancelling a deploy in progress.

The workflow runs no lint or tests: the check workflow does that for the same commit.

## D3. One script names what the site serves

`npm run demo:site` builds the site into `demo-dist/`. For now it is the plain JavaScript
demo; the demo gallery replaces it without touching the workflow. The demo's Vite config
already uses `base: "./"`, so the build works under the repository path of the Pages site.

## D4. Owner setting

Pages must be enabled once with the source "GitHub Actions" (Settings, Pages). The workflow
cannot do that with its own token.
