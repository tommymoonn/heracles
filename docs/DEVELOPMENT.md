# Development

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Use this guide to run Heracles locally and work on the frontend. Testing, deployment, and release
procedures have separate guides.

## Requirements

- Node.js 22.13 or later, but earlier than Node.js 23 (`package.json` and `.node-version`).
- pnpm 10.33.0 (`package.json`).
- PowerShell 7 (`pwsh`) if you need the repository utilities or their tests.

## Set up the workspace

From the repository root, install the locked dependencies:

```sh
pnpm install --frozen-lockfile
```

Start Vite:

```sh
pnpm run dev
```

Open the address printed by Vite. You can then use the timer and records screens in your browser.
Local sessions and preferences are stored in that browser's site data.

## Build and inspect the app

```sh
pnpm run build
pnpm run preview
```

`build` runs the TypeScript project build before Vite creates `dist/`. `preview` serves that output
locally; it does not rebuild it.

For code style and type errors, use the individual commands while editing:

| Command              | Purpose                                  |
| -------------------- | ---------------------------------------- |
| `pnpm run lint`      | Check ESLint rules.                      |
| `pnpm run lint:fix`  | Apply supported ESLint fixes.            |
| `pnpm run fmt`       | Check Prettier formatting.               |
| `pnpm run fmt:fix`   | Format supported files.                  |
| `pnpm run typecheck` | Check the TypeScript project references. |

Run the broader checks described in [Testing](TESTING.md) before handing off changes.

## Where to make changes

- `src/app/`: application composition, routing, and shell.
- `src/features/workout/`: workout state, timing, runtime, and timer interface.
- `src/features/records/`: saved-session views and record queries.
- `src/features/settings/` and `src/features/data/`: preferences and backup operations.
- `src/storage/`: persisted session and settings data.
- `src/shared/`: shared styles, UI components, and utilities.
- `e2e/`: Playwright tests; `tests/`: shared test setup and PowerShell fixtures.

See [Architecture](ARCHITECTURE.md) for the boundaries between the workout model, runtime, and
storage. For working-tree packages, cleanup, and source ZIPs, use the
[repository script reference](../scripts/README.md).
