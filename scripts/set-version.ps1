#requires -Version 7.0

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot "Cli.Common.ps1")

$cli = ConvertFrom-CliArguments -Arguments $args -OptionSpecs @{
    version = @{}
    project = @{ Aliases = @('-p'); Default = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path }
} -Positionals @('version')

if ($cli['help']) {
    Write-CliHelp @'
Usage: .\scripts\set-version.ps1 VERSION [options]

Arguments:
  VERSION                       Semantic version to apply.

Options:
  -p, --project <path>          Project root to update.
  -h, --help                    Show this help.
'@
    return
}

$Version = [string]$cli['version']
$ProjectRoot = [string]$cli['project']

$semVerPattern = '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$'
if ([string]::IsNullOrWhiteSpace($Version) -or $Version -notmatch $semVerPattern) {
    throw "VERSION must be a valid semantic version."
}

$ProjectRoot = [System.IO.Path]::GetFullPath($ProjectRoot).TrimEnd([char[]]@('\', '/'))

if ($null -eq (Get-Command "npm" -ErrorAction SilentlyContinue)) {
    throw "Required command is not available: npm"
}

$paths = [ordered]@{
    Package = Join-Path $ProjectRoot "package.json"
    PackageLock = Join-Path $ProjectRoot "package-lock.json"
}

foreach ($path in $paths.Values) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required version file does not exist: $path"
    }
}

$backups = @{}
foreach ($entry in $paths.GetEnumerator()) {
    $backups[$entry.Key] = Get-Content -Raw -LiteralPath $entry.Value
}

$utf8WithoutBom = [System.Text.UTF8Encoding]::new($false)

Push-Location $ProjectRoot
try {
    & npm version $Version --no-git-tag-version --allow-same-version | Out-Host
    if ($LASTEXITCODE -ne 0) {
        throw "npm failed to update package.json and package-lock.json."
    }

    & (Join-Path $PSScriptRoot "check-release.ps1") '--project' $ProjectRoot

    Write-Host "Updated Heracles to version $Version."
    Write-Host "Add the dated changelog section before creating the release tag."
}
catch {
    foreach ($entry in $paths.GetEnumerator()) {
        [System.IO.File]::WriteAllText($entry.Value, [string]$backups[$entry.Key], $utf8WithoutBom)
    }

    throw
}
finally {
    Pop-Location
}
