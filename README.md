# Heracles

Heracles is a local-only workout timer focused on running and recording timing-only workout sessions with minimal interaction.

## Prerequisites

- Node.js 22
- npm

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

## Browser tests

Install the pinned Chromium browser after `npm ci`:

```sh
npx playwright install chromium
```

On a Linux CI machine, use `npx playwright install --with-deps chromium`.

```sh
npm run test:e2e
npm run test:e2e:ui
```

The suite runs isolated desktop (1440x900) and mobile (390x844) Chromium
contexts. Playwright starts and stops its own Vite server on port 4173; keep
that port free. Tests control time rather than waiting for workout durations.

The E2E server uses the normal Strict Mode app and real IndexedDB, workout
runtime, and alert scheduling. Its dedicated Vite configuration replaces only
browser audio output with a silent adapter, so no speakers or autoplay
permission are needed. Normal development and production builds use the real
chime implementation. Unit/service tests own audio scheduling assertions.

The correction tests cover the current explicit **Undo Set N completion**
control and confirmation. Earlier plan references to a Delete set row menu
refer to the same latest-completion correction flow.

E2E runs separately from the fast `npm run check`, and is included in the
broader `npm run verify` and the dedicated Chromium CI job. Test sources and configuration are
included in `npm run typecheck`. To run one target or exercise repeatability:

```sh
npm run test:e2e -- --project=desktop
npm run test:e2e -- --repeat-each=3
npx playwright show-report
```

Failure screenshots and traces are saved under `test-results/`; the HTML report
is under `playwright-report/`. Both are ignored by Git and project packaging.

Coverage includes Records return context and deletion, backup/import/restore,
theme persistence, keyboard focus, main-content scrolling, and both themes.
The layout review attaches screenshots at 390x844, 1440x700, 1440x900 and
1920x1080. Accessibility tests attach axe results for WCAG A/AA checks; these
automated checks supplement, but do not replace, rendered and assistive-technology review.
The accessibility audit allows browser time to advance because axe schedules
browser tasks. Timing-specific workflow tests retain the controlled clock.
