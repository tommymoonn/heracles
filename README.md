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

- Node.js 22
- npm

Install dependencies:

```sh
npm ci
```

Start the development server:

```sh
npm run dev
```

Build and preview the production app:

```sh
npm run build
npm run preview
```

## Testing

Install Chromium after `npm ci`:

```sh
npx playwright install chromium
```

On Linux CI, install Chromium with its system dependencies:

```sh
npx playwright install --with-deps chromium
```

Run the checks:

```sh
npm run check
npm run test:e2e
npm run test:e2e:ui
npm run verify
```

Playwright runs desktop and mobile Chromium contexts with a controlled clock. Tests use the real IndexedDB and workout runtime, with browser audio replaced by a silent adapter.

Coverage includes session records, backup and restore, theme persistence, keyboard navigation, responsive layouts, accessibility, and session correction.

## GitHub Pages deployment

GitHub Actions builds and tests the production app before deploying it to GitHub Pages. Only pushes to `main` can deploy. Pull requests run the checks without deploying.

The production smoke test can also be run locally after building:

```sh
npm run build
npm run test:e2e:production
```

### Deployment cutover

Do not switch the existing Pages site during development.

When the replacement is ready, a repository administrator must change **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. Disable branch publishing and keep the `github-pages` environment restricted to `main`.

After cutover, verify the live timer, Records views, Saved Session, Settings, responsive navigation, elapsed-time updates, and latest-set correction. Local tests do not establish live deployment acceptance.

## License

Heracles is licensed under the [MIT License](LICENSE).
