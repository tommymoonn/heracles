# Deployment

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Heracles builds to static files in `dist/`. The repository's GitHub Actions workflow can publish
that directory to GitHub Pages.

## Deployment flow

`.github/workflows/ci.yml` runs on pull requests, pushes to `main`, and manual dispatch. The
`static`, `unit`, `browser`, and `pages-verify` jobs run in parallel. On `main`, `deploy` publishes
the build that `pages-verify` tested, but only after all four jobs pass. Runs on `main` queue rather
than cancel each other, so a newer push does not interrupt a deployment.

The build uses relative asset URLs. Production Playwright tests serve the build at `/heracles/`,
which represents the expected Pages repository path.

## Prepare GitHub Pages

Do not change the existing Pages source until the replacement site is ready.

When you're ready to switch:

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions** instead of branch publishing.
3. Restrict the `github-pages` environment to the `main` branch.
4. Push the approved changes to `main` and review the workflow's deployment result.

The workflow requests `pages: write` and `id-token: write` only in the deploy job.

## Check the published site

After deployment, open the live Pages URL and check these user paths:

- Start a workout, complete a set, and let a rest target expire.
- Pause and resume, then finish and save the session.
- Open the saved session from both **Records** views.
- Open **Settings**, change the theme, and revisit the timer.
- Check navigation and timer layout on a narrow screen.

Local Playwright tests check the built artifact but do not prove that the published page or its
configuration is working. See [Testing](TESTING.md) for the local production smoke suite.
