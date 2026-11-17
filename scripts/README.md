# Project scripts

> [!IMPORTANT]
> All of the documentation here are written by LLMs.

Run these commands from the repository root with PowerShell 7. The `pnpm run` aliases in
`package.json` call the same scripts.

Commands use `--kebab-case` flags. The newer CLI also accepts compatible historical PowerShell-style
names where supported. Use `-h` or `--help` to inspect a command's options.

## Commands

| Script                | Purpose                                                         | pnpm alias                                             |
| --------------------- | --------------------------------------------------------------- | ------------------------------------------------------ |
| `apply-changes.ps1`   | Preview or apply a changed-files ZIP                            | `changes:peek`, `changes:apply`, `changes:apply:force` |
| `package-changes.ps1` | Export tracked changes, deletions, and optional untracked files | `changes:package`                                      |
| `restore-changes.ps1` | Restore backed-up overwritten/deleted files                     | `changes:restore`                                      |
| `review-changes.ps1`  | Summarize Git changes and review flags                          | `changes:review`                                       |
| `clean-generated.ps1` | Remove generated files, caches, optionally dependencies         | `clean`, `clean:all`                                   |
| `zip-project.ps1`     | Export committed source or a filtered working tree              | `zip:repo`, `zip:workspace`                            |
| `check-release.ps1`   | Verify pnpm lock, version, tag, optional changelog              | `version:check`, `release:check`                       |
| `set-version.ps1`     | Transactionally update the Heracles package version             | `version:set`                                          |

### Common flags and output

The same concepts use the same flag names wherever available: `--project`, `--output`, `--dry-run`,
`--force`, and `--help`. Short flags include `-p`, `-o`, `-f`, and `-h`. The `-n` flag means
`--dry-run` on previewable commands but `--name` on `package-changes.ps1`.

`Cli.Common.ps1` provides argument parsing, permanent progress steps, size formatting, and status
messages. Output is readable without color and in CI. Set `NO_COLOR=1` to disable semantic color and
transient progress.

## Changed-files workflow

First inspect the working tree:

```powershell
pnpm run changes:review
pnpm run changes:review --files
```

Package changes:

```powershell
pnpm run changes:package --name "refine-timer"
pnpm run changes:package --name "refine-timer" --tracked-only
```

The package includes current tracked modifications and deletions, plus untracked nonignored files by
default. It excludes `.git` and files excluded by Git. Deleted paths are listed in
`.chatgpt-delete-manifest.txt`. New packages also include `.heracles-change-package.json`, with
the project name, source commit, timestamp, tracked-only mode, and file counts. When there are no
changes, packaging exits successfully without producing an archive. Use `--force` to replace an
existing package.

Preview before applying:

```powershell
pnpm run changes:peek
pnpm run changes:apply --zip ..\heracles-refine-timer-changed-files.zip
```

Without `--zip`, the importer selects the newest `heracles*.zip` in Downloads. It refuses to modify
a dirty tracked working tree unless you explicitly pass `--allow-dirty`. Directory removals require
`dir:` in the deletion manifest and `--allow-directory-deletion` at invocation. Paths escaping the
project or touching `.git` are rejected.

New packages include provenance metadata. The importer validates the format, project name, and
declared file counts, and warns if the source commit cannot be found in the destination repository.
Old packages without a provenance manifest remain supported, but have no verifiable baseline.

Overwritten and deleted files are backed up before mutation under
`%LOCALAPPDATA%\Heracles\ChangeImports\<project-name>\` (a temp-directory equivalent is used outside
Windows). Use `--no-backup` only if you have another recovery path. Import is not atomic: if a later
operation fails, inspect the created backup.

Restore a backup:

```powershell
pnpm run changes:restore --dry-run
pnpm run changes:restore
pnpm run changes:restore --backup C:\path\to\backup
```

Restore selects the most recently modified project backup by default. It restores overwritten and
deleted files, but **cannot automatically remove files newly introduced by an import**.

## Repository and workspace ZIPs

The ZIP exporter supports two explicit modes:

| Command                  | Content                                        | Default output                       |
| ------------------------ | ---------------------------------------------- | ------------------------------------ |
| `pnpm run zip:repo`      | Files committed at `HEAD`, using `git archive` | `heracles-repo(yyMMddHHmm).zip`      |
| `pnpm run zip:workspace` | Current local files filtered by `.zipignore`   | `heracles-workspace(yyMMddHHmm).zip` |

Use `zip:repo` for a reproducible committed-source snapshot. It does not include uncommitted changes
or untracked files. Use `zip:workspace` when sharing a working copy, including local `.plans`,
`.project`, and eligible `.dev` resources. The workspace archive excludes dependencies, build
artifacts, browser evidence, scratch files, local secrets, and offline bundle output.

Both modes write `EXPORT_MANIFEST.json` with the export mode, available source commit, tree state,
creation timestamp, and local-only content indicators. Output goes beside the repository unless
overridden with `--output`. The script refuses to overwrite an existing archive or place an archive
inside the exported project.

```powershell
pnpm run zip:repo
pnpm run zip:workspace
pnpm run zip:repo --output C:\Exports\heracles-source.zip
```

`zip:workspace` uses .NET ZIP APIs and reads `.zipignore` directly. Patterns match repository-root
paths or basenames and support `*` and `?`. `.gitignore` does not automatically apply to workspace
exports.

## Cleanup

```powershell
pnpm run clean --dry-run
pnpm run clean
pnpm run clean:all --dry-run
pnpm run clean:all
```

Default cleanup covers disposable frontend output, coverage, Playwright artifacts, and tooling
caches. `node_modules` is preserved unless `--deps` or `--all` is selected. Each target is checked
for tracked files before removal. The script refuses to delete tracked content unless `--force` is
explicitly provided. A dry run shows exact targets and estimated sizes.

## Version and release validation

`version:check` checks the package version and pnpm lockfile. `version:set` updates the version
transactionally, and `release:check` also requires a dated changelog entry. Use
[Releasing](../docs/RELEASING.md) for the release sequence and validation rules.

## Testing

The PowerShell fixtures live in `tests/repository-scripts.ps1`. Use `pnpm run test:scripts` to run
them, or see [Testing](../docs/TESTING.md) for test coverage and CI details.
