# Deployment

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles builds to static files in `dist/`. The repository's GitHub Actions workflow can publish
that directory to GitHub Pages.

## Deployment flow

`.github/workflows/deploy.yml` runs on pushes to `main` and by hand. It first calls
`.github/workflows/ci.yml`, which also runs on pull requests by itself:

- `check` checks formatting, code, types, and the workout model.
- `site` builds the site once and tests that build in a browser.

Only when both pass does `deploy` publish the files that `site` tested. Deployments queue rather than
cancel each other, so a newer push does not interrupt one.

The build uses relative asset URLs. The browser tests serve the build at `/heracles/`, the path
of the Pages site.

## GitHub Pages settings

In the repository's **Settings → Pages**, **Source** is **GitHub Actions**. The `github-pages`
environment should only accept the `main` branch. The workflow requests `pages: write` and
`id-token: write` only in the deploy job.

## Check the published site

After deployment, open the live Pages URL and check these user paths:

- Start a workout, complete a set, and let a rest target expire.
- Pause and resume, then finish and save the session.
- Open the saved session from both **Records** views.
- Open **Settings**, change the theme, and revisit the timer.
- Check navigation and timer layout on a narrow screen.

Local Playwright tests check the built artifact but do not prove that the published page or its
configuration is working. See [Testing](TESTING.md).
