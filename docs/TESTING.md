# Testing

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles uses Vitest for frontend tests, Playwright for browser tests, and PowerShell fixtures for
repository utilities. Run commands from the repository root after
[installing dependencies](DEVELOPMENT.md#set-up-the-workspace).

## Frontend tests

```sh
pnpm run test
```

`test` runs Vitest once. Use `test:watch` while editing, `test:summary` for dot output, or
`test:verbose` for individual test names.

## Browser tests

Install Chromium once:

```sh
pnpm run test:e2e:install
```

For Linux environments that need browser system libraries, use
`pnpm run test:e2e:install --with-deps`.

Run the browser tests:

```sh
pnpm run test:e2e
```

Playwright starts a dedicated Vite server automatically. It exercises desktop and mobile Chromium
projects with a controlled clock, real browser storage, and a silent audio adapter in the test
setup. Use `pnpm run test:e2e:ui` for interactive debugging and `pnpm run test:e2e:typecheck` to
check the E2E TypeScript configuration.

### Test the production build

Build first, then run the production smoke suite:

```sh
pnpm run build
pnpm run test:e2e:production
```

The production config serves the existing `dist/` directory at `/heracles/`. It does not compile a
new build. It uses the normal app build without the development E2E audio replacement.

## Repository script tests

On a machine with PowerShell 7, run:

```sh
pnpm run test:scripts
```

The fixtures in `tests/repository-scripts.ps1` exercise change packages, path safety, backups,
cleanup, source ZIPs, and release validation. See the [script reference](../scripts/README.md) for
the commands under test.

## Full checks

| Command                   | Coverage                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `pnpm run check`          | Prettier, ESLint, TypeScript, E2E typechecking, Vitest, and repository-script fixtures. |
| `pnpm run check:summary`  | The same checks with compact Vitest output.                                             |
| `pnpm run verify`         | `check`, production build, development E2E, and production E2E.                         |
| `pnpm run verify:summary` | Summary form of `verify`.                                                               |

`check` and `verify` require PowerShell 7 because they run `test:scripts`. Browser tests also
require the Playwright Chromium installation.

## CI coverage

`.github/workflows/ci.yml` runs the same jobs on pull requests and on `main`:

| Job            | Coverage                                                      |
| -------------- | ------------------------------------------------------------- |
| `static`       | Prettier, ESLint, and TypeScript, including the E2E project.  |
| `unit`         | Vitest.                                                       |
| `browser`      | Development E2E suite.                                        |
| `pages-verify` | Production build and the production smoke suite against it.   |
| `deploy`       | Publishes the verified build to GitHub Pages, on `main` only. |

If a Playwright suite fails, its job uploads traces and screenshots as an artifact. Repository script
fixtures do not run in CI; run `pnpm run test:scripts` after changing anything in `scripts/`.

A successful test run does not replace verification of the deployed site; see
[Deployment](DEPLOYMENT.md).
