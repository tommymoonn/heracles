#requires -Version 7.0

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot "Cli.Common.ps1")

$cli = ConvertFrom-CliArguments -Arguments $args -OptionSpecs @{
    project = @{ Aliases = @('-p', '-ProjectRoot'); Default = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path }
    tag = @{ Aliases = @('-Tag') }
    'require-changelog' = @{ Kind = 'Switch'; Aliases = @('-RequireChangelogEntry') }
}

if ($cli['help']) {
    Write-CliHelp @'
Usage: .\scripts\check-release.ps1 [options]

Options:
  -p, --project <path>          Project root to validate.
  --tag <tag>                   Expected release tag.
  --require-changelog           Require a matching dated changelog entry and link.
  -h, --help                    Show this help.

Legacy PowerShell flags remain accepted for compatibility.
'@
    return
}

$ProjectRoot = [string]$cli['project']
$Tag = [string]$cli['tag']
$RequireChangelog = [bool]$cli['require-changelog']

$ProjectRoot = [System.IO.Path]::GetFullPath($ProjectRoot).TrimEnd([char[]]@('\', '/'))
$semVerPattern = '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$'

function Read-JsonFile {
    param([Parameter(Mandatory)][string]$Path)

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw "Required release file does not exist: $Path"
    }

    $source = Get-Content -Raw -LiteralPath $Path
    return $source | ConvertFrom-Json
}

$packagePath = Join-Path $ProjectRoot "package.json"
$pnpmLockPath = Join-Path $ProjectRoot "pnpm-lock.yaml"
$changelogPath = Join-Path $ProjectRoot "CHANGELOG.md"

$packageJson = Read-JsonFile -Path $packagePath
if ($packageJson.packageManager -cne "pnpm@10.33.0") {
    throw "package.json must pin packageManager to pnpm@10.33.0."
}

if (Test-Path -LiteralPath (Join-Path $ProjectRoot "package-lock.json")) {
    throw "package-lock.json is obsolete; pnpm-lock.yaml must be the only JavaScript lockfile."
}
if (-not (Test-Path -LiteralPath $pnpmLockPath -PathType Leaf)) {
    throw "Required release file does not exist: pnpm-lock.yaml"
}
if ($packageJson.PSObject.Properties.Name -contains "overrides") {
    throw "Root npm overrides are obsolete; use pnpm.overrides."
}

$version = [string]$packageJson.version
if ([string]::IsNullOrWhiteSpace($version) -or $version -notmatch $semVerPattern) {
    throw "package.json contains an invalid semantic version: $version"
}

if ($null -eq (Get-Command "pnpm" -ErrorAction SilentlyContinue)) {
    throw "Required command is not available: pnpm"
}

# Validate copies: pnpm may normalize a lockfile even with --frozen-lockfile.
$validationRoot = Join-Path ([System.IO.Path]::GetTempPath()) ([System.IO.Path]::GetRandomFileName())
[void][System.IO.Directory]::CreateDirectory($validationRoot)
try {
    Copy-Item -LiteralPath $packagePath -Destination (Join-Path $validationRoot "package.json")
    Copy-Item -LiteralPath $pnpmLockPath -Destination (Join-Path $validationRoot "pnpm-lock.yaml")
    $pnpmVersion = & pnpm --version
    if ($LASTEXITCODE -ne 0 -or "$pnpmVersion".Trim() -cne "10.33.0") {
        throw "Release validation requires pnpm 10.33.0."
    }
    Push-Location $validationRoot
    try {
        & pnpm install --lockfile-only --offline --ignore-scripts --frozen-lockfile | Out-Null
        if ($LASTEXITCODE -ne 0) {
            throw "pnpm rejected package.json and pnpm-lock.yaml consistency."
        }
    }
    finally {
        Pop-Location
    }
}
finally {
    Remove-Item -LiteralPath $validationRoot -Recurse -Force
}

$effectiveTag = $Tag
if ([string]::IsNullOrWhiteSpace($effectiveTag) -and $env:GITHUB_REF_TYPE -eq "tag") {
    $effectiveTag = $env:GITHUB_REF_NAME
}

if (-not [string]::IsNullOrWhiteSpace($effectiveTag)) {
    $expectedTag = "v$version"
    if ($effectiveTag -ne $expectedTag) {
        throw "Release tag '$effectiveTag' does not match version '$version'. Expected '$expectedTag'."
    }
}

if ($RequireChangelog) {
    if (-not (Test-Path -LiteralPath $changelogPath -PathType Leaf)) {
        throw "CHANGELOG.md is required for a release."
    }

    $changelog = Get-Content -Raw -LiteralPath $changelogPath
    $escapedVersion = [regex]::Escape($version)
    $headingPattern = "(?m)^## \[$escapedVersion\] - \d{4}-\d{2}-\d{2}\s*$"
    $linkPattern = "(?m)^\[$escapedVersion\]:\s+\S+\s*$"

    if ($changelog -notmatch $headingPattern) {
        throw "CHANGELOG.md does not contain a dated [$version] release section."
    }

    if ($changelog -notmatch $linkPattern) {
        throw "CHANGELOG.md does not contain a [$version] comparison link."
    }
}

Write-CliHeading -Text 'Release validation'
Write-CliSuccess -Message 'Release configuration is valid.'
Write-CliDetail -Label 'Version' -Value $version
if (-not [string]::IsNullOrWhiteSpace($effectiveTag)) {
    Write-CliDetail -Label 'Tag' -Value $effectiveTag
}
