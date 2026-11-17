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

$packagePath = Join-Path $ProjectRoot "package.json"
if (-not (Test-Path -LiteralPath $packagePath -PathType Leaf)) {
    throw "Required version file does not exist: $packagePath"
}

$originalBytes = [System.IO.File]::ReadAllBytes($packagePath)
$utf8WithoutBom = [System.Text.UTF8Encoding]::new($false)
$versionPattern = [regex]::new('(?m)(^\s*"version"\s*:\s*")[^"]+("\s*,?\s*$)')

Push-Location $ProjectRoot
try {
    $source = Get-Content -Raw -LiteralPath $packagePath
    $match = $versionPattern.Match($source)
    if (-not $match.Success) {
        throw "package.json does not contain a version field."
    }

    $updated = $versionPattern.Replace(
        $source,
        { param($current) "$($current.Groups[1].Value)$Version$($current.Groups[2].Value)" },
        1
    )
    [System.IO.File]::WriteAllText($packagePath, $updated, $utf8WithoutBom)

    # pnpm-lock.yaml does not contain the application version and must remain unchanged.
    & (Join-Path $PSScriptRoot "check-release.ps1") '--project' $ProjectRoot

    Write-Host "Updated Heracles to version $Version."
    Write-Host "Add the dated changelog section before creating the release tag."
}
catch {
    $failure = $_
    try {
        [System.IO.File]::WriteAllBytes($packagePath, $originalBytes)
    }
    catch {
        throw "Version update failed: $($failure.Exception.Message) Restoring package.json also failed: $($_.Exception.Message)"
    }
    throw $failure
}
finally {
    Pop-Location
}
