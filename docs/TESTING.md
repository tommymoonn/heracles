# Testing

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

This is a simple app, and it has few tests on purpose.

## The rule

> A test belongs here only if it answers yes to both questions:
>
> - Does it accept a correct alternative implementation?
> - Does it reject an incorrect implementation?
>
> Check what a visitor or crawler can observe. Do not assert class names, storage keys, style values, wording or call counts. No retries or arbitrary sleeps to hide instability. Review motion and visual polish by eye.
>
> Before adding a test, break the site and see that it fails and that no other test does.

Prefer the cheapest level that catches the failure, and one test per failure.

## What there is

| Command             | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `pnpm run test`     | Vitest: how a workout keeps time, and a save that fails.            |
| `pnpm run test:e2e` | Playwright: the built site at `/heracles/`, as GitHub Pages has it. |
| `pnpm run check`    | Prettier, ESLint, svelte-check, and Vitest.                         |
| `pnpm run verify`   | `check`, a build, and the browser tests: everything CI runs.        |

The browser tests need Chromium once, with `pnpm run test:e2e:install`, and serve `dist/` as it is.
Run `pnpm run build` first after a change, or they test the previous one.

The browser's clock stands still in them unless a test moves it, so nothing has to wait.

## Data from earlier versions

`e2e/fixtures/` holds what the React version of the app stored in a browser, and a backup it
exported. Both are a contract with people who have used Heracles. Do not regenerate them from newer
code or edit them to make a test pass. When the format changes on purpose, add a fixture beside
them.

## By eye

Motion, colors and layout have no tests. After changing them, look at both themes, at phone and
desktop widths, and with reduced motion: a rest draining, paused, and over; the saved screen; opening
a session and going back; the set log; and Settings.

## CI

`.github/workflows/ci.yml` runs `check` and `site` side by side on pull requests, and on `main` before
`deploy.yml` publishes the files that were tested. When a browser test fails, its trace is kept as an
artifact for three days.
