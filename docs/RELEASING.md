# Releasing

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles has one application version in `package.json`. Release scripts validate that version, the
pnpm lockfile, and optional tag and changelog metadata. They do not create GitHub releases or deploy
the site.

## Prepare a version

From the repository root, run:

```powershell
pnpm run version:set 0.2.0
pnpm run version:check
```

Replace `0.2.0` with the intended version. `version:set` updates `package.json` and restores its
previous contents if validation fails. It does not rewrite `pnpm-lock.yaml`, which has no
application version.

`version:check` requires pnpm 10.33.0 and checks `package.json` against an offline frozen-lockfile
validation. It also rejects `package-lock.json` and root-level npm `overrides`.

## Prepare the changelog

Before running the release check, create or update `CHANGELOG.md` with a dated release heading and a
comparison link for the same version:

```markdown
## [0.2.0] - YYYY-MM-DD

[0.2.0]: https://example.com/compare/previous...v0.2.0
```

Replace the date, URL, and version with the real release details. The repository snapshot does not
include a `CHANGELOG.md`, so `release:check` will fail until one exists.

## Validate the candidate

```powershell
pnpm run release:check --tag v0.2.0
pnpm run verify
```

`release:check` checks the changelog and expected tag in addition to the version and lockfile rules.
`verify` runs the frontend, repository tooling, build, and browser suites. Review the changed files
before tagging or publishing anything.

Releases and Pages deployment are separate operations. For the deployment procedure, use
[Deployment](DEPLOYMENT.md). For all repository script flags, use the
[script reference](../scripts/README.md).
