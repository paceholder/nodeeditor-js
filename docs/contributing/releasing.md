# Guide: releasing to npm

Audience: the maintainer who publishes to npm.

This page answers how a new version of `@paceholder/nodeeditor-js` reaches npm. A pushed
version tag starts the release workflow, which stages the version on npm; the version goes
live only when the maintainer approves it on npmjs.com.

## 1. Making a release

This section answers which steps publish a new version.

1. Update the version: `npm version <patch|minor|major> --no-git-tag-version`. It changes
   `package.json` and `package-lock.json`.
2. In `CHANGELOG.md`, turn the `Unreleased` heading into the new version and start a new
   empty `Unreleased` section above it. Commit the three files.
3. Wait for CI to pass on `main`.
4. Create an annotated tag with the same name as the version, without a `v` prefix:
   `git tag -a 0.4.1 -m "message"`.
5. Push the commit, then the tag: `git push` and `git push origin 0.4.1`.
6. The tag starts the release workflow (`.github/workflows/release.yml`). It waits for your
   approval of the `release` environment on GitHub, then runs.
7. When the run is green, the version is staged, not yet installable. On npmjs.com open the
   package's "Staged Packages" tab, check the version and its dist-tag, and press Approve;
   npm asks for the two-factor code. From a terminal the same is
   `npm stage list @paceholder/nodeeditor-js`, `npm stage download <stage-id>` to look at the
   tarball, and `npm stage approve <stage-id>`.

Once a version is published, never move or reuse its tag.

## 2. What the workflow checks

This section answers what the release workflow refuses and what it runs.

The workflow refuses to stage when the tag name differs from the `version` in
`package.json`, or when the tagged commit is not on `main`. It then runs `npm ci`,
`npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and
`node scripts/install-check.mjs`, and finally
`npm stage publish --provenance --access public --tag <dist-tag>`. It never runs
`npm publish`, so a workflow run can never put a version live by itself.

A version with a pre-release part, such as `1.0.0-rc.1`, is staged under the `next`
dist-tag, so `npm install @paceholder/nodeeditor-js` keeps installing the last stable
version. Users opt in with `npm install @paceholder/nodeeditor-js@next`. Every other version
gets `latest`. The dist-tag is fixed when the version is staged; approval cannot change it.

The workflow authenticates with npm through trusted publishing: a short-lived OIDC identity,
with no stored npm token. Provenance is passed only by the workflow; `package.json` does not
set `publishConfig.provenance`, because a provenance attestation needs a supported CI
identity and would make a publish from a laptop fail.

## 3. One-time setup

This section answers which settings outside the repository the workflow relies on. They are
set once, by hand; the workflow cannot create them.

1. **The `release` environment on GitHub.** Settings, Environments, New environment, named
   `release`. Add yourself as a required reviewer, so a pushed tag waits for your approval
   before the job runs. You can also restrict deployment to protected branches and tags.
2. **The trusted publisher on npmjs.com.** In the package settings, add a trusted publisher
   of type GitHub Actions for the repository `paceholder/nodeeditor-js`, the workflow file
   `release.yml` and the environment `release`. This needs a signed-in session with
   two-factor authentication; an access token that bypasses it is refused. Under "Allowed
   actions" leave both boxes empty ("Allow npm publish" and "Allow npm dist-tag"):
   `npm stage publish` is always allowed, and it is the only thing the workflow does. A new
   trusted publisher expires unless it is used within two days, so set it up shortly before
   a release. Delete any npm token that was created for CI.
3. **Protection for `main`**, so only reviewed commits can be tagged for release.

A trusted publisher can be added only to a package that already exists on the registry, so
the very first version of a package is published by hand: from a clean checkout of `main`,
run the gates (`npm ci`, `npm run lint`, `npm run typecheck`, `npm test`,
`npm run test:browser`, `npm run build`, `node scripts/install-check.mjs`), check
`npm pack --dry-run` (it must list only `dist/`, `package.json`, `README.md` and `LICENSE`),
sign in with `npm login` as an owner of the `@paceholder` scope, and run
`npm publish --access public`. `prepublishOnly` runs lint, typecheck and tests, and `prepare`
builds `dist/`. Such a version has no provenance attestation.

### Updating the pinned actions

This answers how to move a workflow to a newer version of an action.

Third-party actions are referenced by full commit, with the version in a comment, so a moved
tag cannot change what runs. To update one, look up the commit of the new tag
(`git ls-remote --tags https://github.com/actions/checkout 'v4*'`, or the release page),
replace the commit and the comment in every workflow file that uses it (`ci.yml`,
`pages.yml`, `release.yml`), and run `npm test` (`scripts/workflows.test.ts` checks the
format).

## 4. Mistakes

This section answers how to recover from a bad release.

- If the workflow fails before staging, fix the problem, bump nothing, delete the remote tag
  (`git push origin :refs/tags/<tag>`), recreate it on the fixed commit and push it again.
  This is safe only while nothing was staged or published for that version.
- A staged version that should not go live is removed with Reject on the "Staged Packages"
  tab, or with `npm stage reject <stage-id>`. A staged version holds its version number like
  a published one, so reject it before the same version is staged again.
- A published version can be removed with `npm unpublish @paceholder/nodeeditor-js@<version>`
  only within 72 hours of publishing, and only if nothing depends on it. After that, publish
  a fixed version and mark the bad one with `npm deprecate`.
- A version number can never be published again once used, even after an unpublish.

Previous: [Design choices](../concepts/design-choices.md)
