# Notes

## First staged release: 0.4.0 (2026-12-10)

- The release workflow run for tag `0.4.0` was green. It waited for the owner's approval in
  the `release` environment, then ran the tag check, the gates, the build, the consumer smoke
  and `npm stage publish --provenance --access public --tag latest`.
- The version was staged with tag `latest` and appeared under "Staged Packages". The owner
  approved it on npmjs.com with two-factor authentication.
- After approval `latest` is 0.4.0. A clean install works, and `npm audit signatures`
  reports a verified registry signature and a verified provenance attestation. The
  provenance statement was published to the public Sigstore transparency log.
- `npm stage publish` runs the package's lifecycle scripts like `npm publish`: the log shows
  `prepublishOnly` (lint, typecheck, tests) and `prepare` (the build) both ran. The workflow's
  own gates before it therefore run a second time; harmless, about a minute.
- npm printed `Unknown user config "always-auth"`, from the `.npmrc` that `actions/setup-node`
  writes. A warning only; it will stop working in the next major npm.
