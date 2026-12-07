# Heracles

Heracles is a local-only workout timer for running and recording timing-only workout sessions with minimal interaction. Everything runs in the browser: no accounts, no network calls, no server. Active workouts and completed sessions are stored on the device.

## Features

- **Timing-only workouts.** Start a session, log a set, and Heracles tracks active elapsed time separately from rest.
- **Rest timing and alerts.** Each set opens a rest period with an adjustable target. When the target is reached the timer goes into overtime, and an optional alert (with an optional repeat) fires.
- **Pause, resume, and recovery.** Pausing excludes time from the active total. An in-progress workout is persisted continuously, so a reload or crash recovers the live session.
- **Finish review and safe discard.** Finishing shows a review before saving. Discarding an active workout asks for confirmation and never touches already-saved sessions.
- **Records.** Completed sessions are listed newest-first, with total workout duration, set count, and total rest time, and can be opened as a saved-session surface. List and calendar representations are available.

## Prerequisites

- Node.js 22 (`>=22.13 <23`)
- npm
- PowerShell 7 for the repository tooling scripts (release, packaging, cleanup). The frontend commands below do not need it.

## Development

Install the locked dependencies:

```sh
npm ci
```

Start the development server:

```sh
npm run dev
```

Create a production build:

```sh
npm run build
```

Preview the production build locally:

```sh
npm run preview
```

## Quality commands

| Command             | Purpose                                                       |
| ------------------- | ------------------------------------------------------------- |
| `npm run fmt`       | Check formatting with Prettier.                               |
| `npm run fmt:fix`   | Apply Prettier formatting.                                    |
| `npm run lint`      | Lint with ESLint.                                             |
| `npm run typecheck` | Type-check the project with `tsc -b`.                         |
| `npm test`          | Run the Vitest suite once.                                    |
| `npm run test:watch`| Run Vitest in watch mode.                                     |
| `npm run check`     | Format, lint, typecheck, and run the frontend + script suites.|
| `npm run verify`    | `check` followed by a production build.                       |

`npm run check` also runs `npm run test:scripts`, which exercises the PowerShell tooling against disposable repositories and requires PowerShell 7.

## Project layout

```text
src/
  app/         Application shell, primary navigation, and top-level routing.
  features/
    workout/   Session timing model, state transitions, runtime, and UI.
    records/   Completed-session listing and saved-session views.
    settings/  Settings surface.
  shared/      Design tokens, styles, and UI primitives.
  storage/     IndexedDB driver and schema, workout serialization, settings.
tests/         Shared test setup and the repository-script fixtures.
scripts/       PowerShell tooling for release, packaging, and cleanup.
```

## Data and storage

- **Active workout** — an IndexedDB object store, written as the session progresses so the live timer can be recovered.
- **Completed sessions** — an IndexedDB object store holding finished sessions shown under Records.
- **Settings** — `localStorage` under `heracles.settings`, validated against a schema version.

Persisted payloads are version-checked and validated on load; unsupported or malformed data raises a persistence error rather than being silently accepted.

## Repository tooling

Release metadata, change packaging, and generated-output cleanup are handled by PowerShell scripts described in [`scripts/README.md`](scripts/README.md). Common entry points:

```sh
npm run version:check
npm run release:check -- --tag v0.1.0
npm run zip
npm run clean
```

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

- **Frontend** jobs on Ubuntu covering format, lint, typecheck, and tests.
- **Build** on Ubuntu running `npm run build`.
- **Repository tooling** on Windows running `npm run test:scripts`.
