#requires -Version 7.0

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'Cli.Common.ps1')

$cli = ConvertFrom-CliArguments -Arguments $args -OptionSpecs @{
    version = @{ Aliases = @('-Version') }
    project = @{ Aliases = @('-p', '-ProjectRoot'); Default = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path }
} -Positionals @('version')

if ($cli['help']) {
    Write-CliHelp @'
Usage: .\scripts\set-version.ps1 VERSION [options]

Arguments:
  VERSION                       Semantic version to apply.

Options:
  -p, --project <path>          Project root to update.
  -h, --help                    Show this help.

Legacy -Version and -ProjectRoot flags remain accepted for compatibility.
'@
    return
}

$Version = [string]$cli['version']
$ProjectRoot = [System.IO.Path]::GetFullPath([string]$cli['project']).TrimEnd([char[]]@('\', '/'))
$semVerPattern = '^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$'
if ([string]::IsNullOrWhiteSpace($Version) -or $Version -notmatch $semVerPattern) {
    throw 'VERSION must be a valid semantic version.'
}

$packagePath = Join-Path $ProjectRoot 'package.json'
if (-not (Test-Path -LiteralPath $packagePath -PathType Leaf)) {
    throw "Required version file does not exist: $packagePath"
}

$originalBytes = [System.IO.File]::ReadAllBytes($packagePath)
$utf8WithoutBom = [System.Text.UTF8Encoding]::new($false)
$versionPattern = [regex]::new('(?m)(^\s*"version"\s*:\s*")[^"]+("\s*,?\s*$)')

Write-CliHeading -Text "Updating Heracles to $Version"
Push-Location $ProjectRoot
try {
    Write-CliStep -Current 1 -Total 2 -Message 'Updating package metadata'
    $source = Get-Content -Raw -LiteralPath $packagePath
    $match = $versionPattern.Match($source)
    if (-not $match.Success) {
        throw 'package.json does not contain a version field.'
    }
    $updated = $versionPattern.Replace(
        $source,
        { param($current) "$($current.Groups[1].Value)$Version$($current.Groups[2].Value)" },
        1
    )
    [System.IO.File]::WriteAllText($packagePath, $updated, $utf8WithoutBom)

    # pnpm-lock.yaml has no application version. It must not be rewritten by version:set.
    Write-CliStep -Current 2 -Total 2 -Message 'Validating release metadata'
    & (Join-Path $PSScriptRoot 'check-release.ps1') '--project' $ProjectRoot
    if (-not $?) {
        throw 'Post-update release validation failed.'
    }

    Write-CliSuccess -Message "Updated Heracles to version $Version."
    Write-CliDetail -Label 'Next' -Value 'Add the dated changelog section before creating the release tag.'
}
catch {
    $failure = $_
    try {
        [System.IO.File]::WriteAllBytes($packagePath, $originalBytes)
    }
    catch {
        throw "Version update failed: $($failure.Exception.Message) Restoring package.json also failed: $($_.Exception.Message)"
    }
    Write-CliWarning -Message 'Version update failed. Original package.json was restored.'
    throw $failure
}
finally {
    Pop-Location
}
