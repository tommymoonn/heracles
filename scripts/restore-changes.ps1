#requires -Version 7.0

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot "Cli.Common.ps1")

$cli = ConvertFrom-CliArguments -Arguments $args -OptionSpecs @{
    project = @{ Aliases = @("-p"); Default = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path }
    backup = @{}
    "dry-run" = @{ Kind = "Switch"; Aliases = @("-n") }
}

if ($cli["help"]) {
    Write-CliHelp @'
Usage: .\scripts\restore-changes.ps1 [options]

Options:
  -p, --project <path>          Project root to restore into.
  --backup <path>               Restore a specific backup.
  -n, --dry-run                 Preview without restoring files.
  -h, --help                    Show this help.
'@
    return
}

$ProjectRoot = [string]$cli["project"]
$BackupPath = $cli["backup"]
$DryRun = [bool]$cli["dry-run"]

$ProjectRoot = [System.IO.Path]::GetFullPath($ProjectRoot).TrimEnd([char[]]@("\", "/"))
$PathComparison = if ($IsWindows) {
    [System.StringComparison]::OrdinalIgnoreCase
}
else {
    [System.StringComparison]::Ordinal
}
$DirectorySeparator = [System.IO.Path]::DirectorySeparatorChar
$ProjectRootPrefix = "$ProjectRoot$DirectorySeparator"

function Resolve-SafeProjectPath {
    param(
        [Parameter(Mandatory)]
        [string]$RelativePath
    )

    $portable = $RelativePath.Trim().Replace("\", "/")

    if (
        [string]::IsNullOrWhiteSpace($portable) -or
        $portable.StartsWith("/") -or
        $portable -match '^[A-Za-z]:' -or
        $portable -match '(^|/)\.\.(/|$)' -or
        $portable -match '(^|/)\.git(/|$)'
    ) {
        throw "Unsafe project-relative path: $RelativePath"
    }

    $normalized = $portable.Replace([char]"/", $DirectorySeparator)
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $ProjectRoot $normalized))

    if (-not $fullPath.StartsWith($ProjectRootPrefix, $PathComparison)) {
        throw "Path resolves outside the project root: $RelativePath"
    }

    return $fullPath
}

if (-not (Test-Path -LiteralPath $ProjectRoot -PathType Container)) {
    throw "Project root does not exist: $ProjectRoot"
}

$projectName = Split-Path $ProjectRoot -Leaf
$backupBase = if ($env:LOCALAPPDATA) {
    Join-Path (Join-Path (Join-Path $env:LOCALAPPDATA "Heracles") "ChangeImports") $projectName
}
else {
    Join-Path (Join-Path ([System.IO.Path]::GetTempPath()) "Heracles-ChangeImports") $projectName
}

if ([string]::IsNullOrWhiteSpace([string]$BackupPath)) {
    if (-not (Test-Path -LiteralPath $backupBase -PathType Container)) {
        throw "No change-import backups were found for '$projectName' under: $backupBase"
    }

    $latestBackup = Get-ChildItem -LiteralPath $backupBase -Directory |
        Sort-Object LastWriteTimeUtc, Name -Descending |
        Select-Object -First 1

    if ($null -eq $latestBackup) {
        throw "No change-import backups were found for '$projectName' under: $backupBase"
    }

    $BackupPath = $latestBackup.FullName
}
else {
    $BackupPath = [System.IO.Path]::GetFullPath([string]$BackupPath)
}

if (-not (Test-Path -LiteralPath $BackupPath -PathType Container)) {
    throw "Backup directory does not exist: $BackupPath"
}

$backupFiles = @(Get-ChildItem -LiteralPath $BackupPath -File -Recurse -Force)
$backupDirectories = @(
    Get-ChildItem -LiteralPath $BackupPath -Directory -Recurse -Force |
        Sort-Object { $_.FullName.Length }
)

if ($backupFiles.Count -eq 0 -and $backupDirectories.Count -eq 0) {
    throw "Backup directory is empty: $BackupPath"
}

foreach ($file in $backupFiles) {
    $relativePath = [System.IO.Path]::GetRelativePath($BackupPath, $file.FullName)
    [void](Resolve-SafeProjectPath -RelativePath $relativePath)
}

foreach ($directory in $backupDirectories) {
    $relativePath = [System.IO.Path]::GetRelativePath($BackupPath, $directory.FullName)
    [void](Resolve-SafeProjectPath -RelativePath $relativePath)
}

Write-Host "Backup:  $BackupPath"
Write-Host "Project: $ProjectRoot"
Write-Host ""

$createdDirectoryCount = 0
$restoredFileCount = 0

foreach ($directory in $backupDirectories) {
    $relativePath = [System.IO.Path]::GetRelativePath($BackupPath, $directory.FullName)
    $targetPath = Resolve-SafeProjectPath -RelativePath $relativePath

    if (Test-Path -LiteralPath $targetPath -PathType Container) {
        continue
    }

    if ($DryRun) {
        Write-Host "WOULD CREATE  $relativePath"
    }
    else {
        New-Item -ItemType Directory -Path $targetPath -Force | Out-Null
        Write-Host "CREATED       $relativePath"
    }

    $createdDirectoryCount++
}

foreach ($file in $backupFiles) {
    $relativePath = [System.IO.Path]::GetRelativePath($BackupPath, $file.FullName)
    $targetPath = Resolve-SafeProjectPath -RelativePath $relativePath

    if ($DryRun) {
        Write-Host "WOULD RESTORE $relativePath"
        $restoredFileCount++
        continue
    }

    $targetParent = Split-Path $targetPath -Parent
    New-Item -ItemType Directory -Path $targetParent -Force | Out-Null
    Copy-Item -LiteralPath $file.FullName -Destination $targetPath -Force
    Write-Host "RESTORED      $relativePath"
    $restoredFileCount++
}

Write-Host ""
Write-Host "Restored files:      $restoredFileCount"
Write-Host "Created directories: $createdDirectoryCount"

if ($DryRun) {
    Write-Host "Mode: dry run, no project files were changed"
}
else {
    Write-Warning "Backups contain overwritten and deleted paths only. Files newly added by an import are not automatically removed by restore-changes.ps1."

    if (Test-Path -LiteralPath (Join-Path $ProjectRoot ".git")) {
        Write-Host ""
        Write-Host "Git status:"
        & git -C $ProjectRoot status --short
    }
}
