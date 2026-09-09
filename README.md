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

## GitHub Pages deployment

CI builds production once and preserves `production-dist`. A separate Chromium
smoke gate downloads that artifact and serves it at `/heracles/`, using the real
production adapters. Run the same gate locally after building:

```sh
npm run build
npm run test:e2e:production
```

Keep port 4174 free. This command tests existing `dist/` without rebuilding;
`npm run verify` builds once and includes both browser suites. Production smoke
reports are under `playwright-report/production/` and `test-results/production/`.
The existing relative Vite asset base and hash routes support the project URL
`https://tommymoonn.github.io/heracles/`, including reloads of hash routes.

Only pushes to `main` can package and deploy Pages, after all frontend checks,
the build, repository tooling, development E2E, and production smoke pass.
Pages packaging downloads the same immutable, run-scoped production artifact;
deployment does not install dependencies, rebuild, or rerun checks. Only the
deploy job receives Pages write and OIDC permissions. Workflow cancellation
supersedes older runs on the same ref; the Pages deployment group also serializes
and cancels superseded deploy jobs. Pull requests run gates but cannot deploy.

### Intentional cutover

Do not switch the archived site during development. When intentionally merging
the replacement deployment, a repository administrator must change **Settings →
Pages → Build and deployment → Source** from branch publishing to **GitHub
Actions**. Branch publishing must not remain enabled: it is a separate deployment
path outside these quality gates. No workflow changes the repository setting
automatically. Keep the `github-pages` environment restricted to `main`.

After the authorized cutover, verify the successful CI run and its `github-pages`
deployment URL. Smoke-test Timer, Records Calendar and List, Saved Session,
Settings, mobile/desktop navigation, advancing sidebar elapsed time, and immediate
latest-set correction on the live site. Local artifact tests do not establish
live deployment acceptance. Release metadata and tagging belong to phase 0.1.0.57.
