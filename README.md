# Heracles

A local-only workout timer for running and timing-only workout sessions.

## Features

- **Workout timer** - record timing-only workout sessions with minimal interaction.
- **Session records** - browse saved sessions in Calendar and List views.
- **Session correction** - undo the latest set completion with confirmation.
- **Backup and restore** - export, import, and restore workout data.
- **Theme settings** - switch between themes and keep your preference.

## Development

### Prerequisites

- Node.js 22 (see `.node-version`)
- pnpm 10.33.0 (pinned in `package.json`)

Enable the pinned pnpm version with Corepack, then install dependencies:

```sh
corepack enable
corepack prepare pnpm@10.33.0 --activate
pnpm install --frozen-lockfile
```

Start the development server:

```sh
pnpm run dev
```

Build and preview the production app:

```sh
pnpm run build
pnpm run preview
```

## Testing

Install Chromium after `pnpm install --frozen-lockfile`:

```sh
pnpm run test:e2e:install
```

On Linux CI, install Chromium with its system dependencies:

```sh
pnpm run test:e2e:install --with-deps
```

Run the checks:

```sh
pnpm run check
pnpm run test:e2e
pnpm run test:e2e:ui
pnpm run verify
```

`check` runs formatting, linting, application and E2E typechecking, unit tests, and repository-script checks. `verify` also builds the app and runs development and production E2E tests. `test:e2e` runs Playwright directly; use `test:e2e:typecheck` to check the E2E TypeScript configuration separately.

Playwright runs desktop and mobile Chromium contexts with a controlled clock. Tests use the real IndexedDB and workout runtime, with browser audio replaced by a silent adapter.

Coverage includes session records, backup and restore, theme persistence, keyboard navigation, responsive layouts, accessibility, and session correction.

## Repository utilities

The PowerShell tooling under `scripts/` supports changed-files packages, Git change review, safe cleanup, release validation, and two source-export modes:

```powershell
pnpm run changes:review
pnpm run changes:package --name "timer-fix"
pnpm run changes:peek
pnpm run zip:repo
pnpm run zip:workspace
```

`zip:repo` captures committed source only. `zip:workspace` includes filtered local development context according to `.zipignore`. See [scripts/README.md](scripts/README.md) for the command contracts, backup location, safety flags, and versioning workflow.

## GitHub Pages deployment

GitHub Actions builds and tests the production app before deploying it to GitHub Pages. Only pushes to `main` can deploy. Pull requests run the checks without deploying.

The production smoke test can also be run locally after building:

```sh
pnpm run build
pnpm run test:e2e:production
```

### Deployment cutover

Do not switch the existing Pages site during development.

When the replacement is ready, a repository administrator must change **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Disable branch publishing and keep the `github-pages` environment restricted to `main`.

After cutover, verify the live timer, Records views, Saved Session, Settings, responsive navigation, elapsed-time updates, and latest-set correction. Local tests do not establish live deployment acceptance.

## License

Heracles is licensed under the [MIT License](LICENSE).
