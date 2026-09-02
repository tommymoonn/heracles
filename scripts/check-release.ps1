#requires -Version 7.0

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot "Cli.Common.ps1")

$cli = ConvertFrom-CliArguments -Arguments $args -OptionSpecs @{
    project = @{ Aliases = @('-p'); Default = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path }
    tag = @{}
    'require-changelog' = @{ Kind = 'Switch' }
}

if ($cli['help']) {
    Write-CliHelp @'
Usage: .\scripts\check-release.ps1 [options]

Options:
  -p, --project <path>          Project root to validate.
  --tag <tag>                   Expected release tag.
  --require-changelog           Require a matching dated changelog entry and link.
  -h, --help                    Show this help.
'@
    return
}

$ProjectRoot = [string]$cli['project']
$Tag = [string]$cli['tag']
$RequireChangelog = [bool]$cli['require-changelog']

$ProjectRoot = [System.IO.Path]::GetFullPath($ProjectRoot).TrimEnd([char[]]@('\', '/'))
$semVerPattern = '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$'

function Read-JsonFile {
    param(
        [Parameter(Mandatory)]
        [string]$Path,

        [Parameter()]
        [switch]$AsHashtable
    )

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) {
        throw "Required release file does not exist: $Path"
    }

    $source = Get-Content -Raw -LiteralPath $Path

    if ($AsHashtable) {
        return $source | ConvertFrom-Json -AsHashtable
    }

    return $source | ConvertFrom-Json
}

$packagePath = Join-Path $ProjectRoot "package.json"
$packageLockPath = Join-Path $ProjectRoot "package-lock.json"
$changelogPath = Join-Path $ProjectRoot "CHANGELOG.md"

$packageJson = Read-JsonFile -Path $packagePath
$packageLock = Read-JsonFile -Path $packageLockPath -AsHashtable

$packageLockPackages = $packageLock["packages"]
if ($null -eq $packageLockPackages) {
    throw "package-lock.json does not contain the packages map."
}

$packageLockRoot = $packageLockPackages[""]
if ($null -eq $packageLockRoot) {
    throw "package-lock.json does not contain the root package entry."
}

$versions = [ordered]@{
    "package.json" = [string]$packageJson.version
    "package-lock.json" = [string]$packageLock["version"]
    "package-lock.json root" = [string]$packageLockRoot["version"]
}

foreach ($entry in $versions.GetEnumerator()) {
    if ([string]::IsNullOrWhiteSpace($entry.Value)) {
        throw "$($entry.Key) does not contain a release version."
    }

    if ($entry.Value -notmatch $semVerPattern) {
        throw "$($entry.Key) contains an invalid semantic version: $($entry.Value)"
    }
}

$version = $versions["package.json"]
$mismatches = @($versions.GetEnumerator() | Where-Object Value -ne $version)
if ($mismatches.Count -gt 0) {
    $details = $versions.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }
    throw "Release versions are not aligned: $($details -join ', ')"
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

Write-Host "Release configuration is valid."
Write-Host "Version: $version"
if (-not [string]::IsNullOrWhiteSpace($effectiveTag)) {
    Write-Host "Tag:     $effectiveTag"
}
