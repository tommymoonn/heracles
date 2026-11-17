# Project Scripts

Run from the project root with PowerShell 7.

Public flags use Git-style `--kebab-case`. No legacy wrapper names or PowerShell-style compatibility aliases are supported.

Every command supports `-h` / `--help`.

## Commands

| Script                | Purpose                                                     | Example                                                |
| --------------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| `apply-changes.ps1`   | Apply a changed-files ZIP safely.                           | `.\scripts\apply-changes.ps1 --dry-run`                |
| `package-changes.ps1` | Package current Git changes.                                | `.\scripts\package-changes.ps1 --name "phase-0.1.0.4"` |
| `review-changes.ps1`  | Summarize working-tree changes.                             | `.\scripts\review-changes.ps1 --files`                 |
| `restore-changes.ps1` | Restore overwritten/deleted paths from an import backup.    | `.\scripts\restore-changes.ps1 --dry-run`              |
| `clean-generated.ps1` | Remove generated frontend output and caches safely.         | `.\scripts\clean-generated.ps1 --dry-run`              |
| `zip-project.ps1`     | Create `heracles(yyMMddHHmm).zip` using `.zipignore`.       | `.\scripts\zip-project.ps1`                            |
| `set-version.ps1`     | Update web package version metadata transactionally.        | `.\scripts\set-version.ps1 0.1.0`                      |
| `check-release.ps1`   | Validate web package, tag, and optional changelog metadata. | `.\scripts\check-release.ps1 --tag v0.1.0`             |

## Common flags

Use the same long names when a command exposes the same concept:

```text
--project <path>
--output <path>
--dry-run
--force
--help
```

Short aliases are command-specific. `-p`, `-o`, `-f`, and `-h` keep their obvious meanings where exposed; `-n` is `--dry-run` on previewable commands but `--name` on `package-changes.ps1`.

## `apply-changes.ps1`

```text
--zip <path>
-p, --project <path>
--downloads <path>
--pattern <glob>
--strip-root
-n, --dry-run
--allow-dirty
--no-backup
--allow-directory-deletion
-h, --help
```

Without `--zip`, the newest file matching `heracles*.zip` in Downloads is selected by modification time. Browser duplicate names such as `heracles(1).zip` and `heracles(2).zip` are valid matches.

Tracked working-tree changes are rejected by default. Use `--allow-dirty` only after reviewing the risk.

Overwritten and deleted paths are backed up before mutation unless `--no-backup` is supplied. Backups live outside the repository under:

```text
%LOCALAPPDATA%\Heracles\ChangeImports\<project-name>\
```

A temporary-directory equivalent is used when `LOCALAPPDATA` is unavailable.

The importer rejects absolute paths, parent traversal, `.git` targets, unsafe deletion-manifest entries, and directory deletions that are not both explicitly marked with `dir:` and enabled with `--allow-directory-deletion`.

```powershell
.\scripts\apply-changes.ps1 --dry-run
.\scripts\apply-changes.ps1 --zip ..\heracles-phase-0.1.0.4-changed-files.zip
```

## `package-changes.ps1`

```text
-n, --name <slug>
-p, --project <path>
-o, --output <path>
--tracked-only
-f, --force
-h, --help
```

Packaging is driven by Git state:

- modified tracked files are copied;
- tracked deletions are recorded in `.chatgpt-delete-manifest.txt`;
- untracked non-ignored files are included by default;
- ignored files are naturally excluded by `git ls-files --others --exclude-standard`;
- `.git` content is never packaged.

Use `--tracked-only` when untracked files must be excluded.

```powershell
.\scripts\package-changes.ps1 --name "phase-0.1.0.4"
```

## `review-changes.ps1`

```text
-p, --project <path>
--files
-h, --help
```

The review summarizes statuses and areas, then flags deletions, source-without-test changes, generated output, dependency metadata, workflow edits, large files, and Git whitespace errors.

## `restore-changes.ps1`

```text
-p, --project <path>
--backup <path>
-n, --dry-run
-h, --help
```

Without `--backup`, the newest Heracles import backup for the project is selected. Restore reinstates only paths that existed before an import and were therefore backed up. Files newly added by an import are not automatically removed.

## `clean-generated.ps1`

```text
-p, --project <path>
--deps
--all
-n, --dry-run
-f, --force
-h, --help
```

The default cleanup targets only disposable frontend output and caches owned by the current Heracles toolchain:

```text
dist/
coverage/
.eslintcache
.vite/
node_modules/.vite/
node_modules/.cache/
node_modules/.tmp/
```

`node_modules/` itself is preserved unless `--deps` or `--all` is supplied. Before removing any selected target, the script asks Git whether tracked files exist under that path and refuses the cleanup unless `--force` is explicitly supplied.

Use dry-run before destructive cleanup when you want to review the selected paths and approximate size:

```powershell
.\scripts\clean-generated.ps1 --dry-run
.\scripts\clean-generated.ps1 --all --dry-run
```

## `zip-project.ps1`

The full-project ZIP command is intentionally zero-config. It derives the project slug from the repository directory, timestamps the archive with `yyMMddHHmm`, writes it next to the repository, and uses `.zipignore` as the packaging contract.

For a repository directory named `heracles`, output is:

```text
heracles(yyMMddHHmm).zip
```

The `.zipignore` policy keeps agent-useful local specification, planning, and development-script context available while excluding dependencies, generated builds, caches, scratch content, generated ChatGPT bundles, logs, nested ZIPs, and `.git`.

```powershell
.\scripts\zip-project.ps1
```

## `set-version.ps1`

```text
set-version.ps1 VERSION
-p, --project <path>
-h, --help
```

`VERSION` is the primary positional operand. The script validates semantic-version syntax, edits the `package.json` version, and validates the release metadata. The original manifest bytes are restored if validation fails. `pnpm-lock.yaml` contains dependency resolutions, not the application version, and remains untouched.

```powershell
.\scripts\set-version.ps1 0.1.0
pnpm run version:set 0.1.0
```

## `check-release.ps1`

```text
-p, --project <path>
--tag <tag>
--require-changelog
-h, --help
```

The release check validates only metadata owned by the Heracles web project:

- the `package.json` version and `packageManager` pin (`pnpm@10.33.0`);
- absence of the obsolete `package-lock.json`;
- `pnpm-lock.yaml`/manifest consistency, using an offline frozen lockfile check in a disposable directory;
- an explicit `--tag`, or the GitHub tag environment when running on a tag ref;
- a dated `CHANGELOG.md` section and comparison link when `--require-changelog` is requested.

There are no Rust, Tauri, Windows installer, or bundle-staging checks.

```powershell
pnpm run version:check
pnpm run release:check --tag v0.1.0
```

## Tests

The disposable-repository safety suite runs the scripts against temporary Git repositories and package/changelog fixtures. It validates change import/export, full-project ZIP and cleanup behavior, plus transactional web release metadata handling:

```powershell
pnpm run test:scripts
```

The repository `check` command includes this suite after the frontend tests.

## pnpm aliases

`version:check` validates package and lockfile metadata. `release:check` additionally requires a matching dated changelog section and comparison link, as in Archeion. Create those release records before running it.

`zip:workspace` is intentionally the only ZIP alias for now. The current Heracles script exports the filtered working tree, not a clean Git snapshot, so adding a `zip:repo` alias would be misleading until the script is updated.

```powershell
pnpm run version:check
pnpm run version:set 0.1.0
pnpm run release:check --tag v0.1.0
pnpm run zip:workspace
pnpm run clean
pnpm run clean --dry-run
pnpm run clean:all --dry-run
pnpm run changes:peek
pnpm run changes:apply
pnpm run changes:apply:force
pnpm run changes:package --name "phase-0.1.0.4"
pnpm run changes:restore
pnpm run changes:review --files
```

Pass script arguments directly after the script name. A separate `--` is not needed.
