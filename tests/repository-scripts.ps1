#requires -Version 7.0

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

$RepositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ScriptsRoot = Join-Path $RepositoryRoot "scripts"
$PowerShellExecutable = (Get-Process -Id $PID).Path
$script:FailureCount = 0

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Assert-True {
    param(
        [Parameter(Mandatory)]
        [bool]$Condition,

        [Parameter(Mandatory)]
        [string]$Message
    )

    if (-not $Condition) {
        throw $Message
    }
}

function Assert-False {
    param(
        [Parameter(Mandatory)]
        [bool]$Condition,

        [Parameter(Mandatory)]
        [string]$Message
    )

    if ($Condition) {
        throw $Message
    }
}

function Assert-Equal {
    param(
        [Parameter(Mandatory)]
        [AllowNull()]
        [object]$Expected,

        [Parameter(Mandatory)]
        [AllowNull()]
        [object]$Actual,

        [Parameter(Mandatory)]
        [string]$Message
    )

    if ($Expected -ne $Actual) {
        throw "$Message`nExpected: $Expected`nActual:   $Actual"
    }
}

function Assert-Contains {
    param(
        [Parameter(Mandatory)]
        [string]$Text,

        [Parameter(Mandatory)]
        [string]$ExpectedSubstring,

        [Parameter(Mandatory)]
        [string]$Message
    )

    if (-not $Text.Contains($ExpectedSubstring, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "$Message`nExpected substring: $ExpectedSubstring`nText:`n$Text"
    }
}

function Invoke-Process {
    param(
        [Parameter(Mandatory)]
        [string]$FileName,

        [Parameter(Mandatory)]
        [AllowEmptyCollection()]
        [string[]]$Arguments,

        [string]$WorkingDirectory,

        [hashtable]$Environment = @{}
    )

    $startInfo = [System.Diagnostics.ProcessStartInfo]::new()
    $startInfo.FileName = $FileName
    $startInfo.UseShellExecute = $false
    $startInfo.RedirectStandardOutput = $true
    $startInfo.RedirectStandardError = $true

    if ($WorkingDirectory) {
        $startInfo.WorkingDirectory = $WorkingDirectory
    }

    foreach ($argument in $Arguments) {
        [void]$startInfo.ArgumentList.Add($argument)
    }

    foreach ($entry in $Environment.GetEnumerator()) {
        $startInfo.Environment[[string]$entry.Key] = [string]$entry.Value
    }

    $process = [System.Diagnostics.Process]::new()
    $process.StartInfo = $startInfo

    if (-not $process.Start()) {
        throw "Unable to start process: $FileName"
    }

    $stdout = $process.StandardOutput.ReadToEnd()
    $stderr = $process.StandardError.ReadToEnd()
    $process.WaitForExit()

    return [pscustomobject]@{
        ExitCode = $process.ExitCode
        StdOut = $stdout
        StdErr = $stderr
        Combined = "$stdout`n$stderr"
    }
}

function Invoke-Git {
    param(
        [Parameter(Mandatory)]
        [string]$Project,

        [Parameter(Mandatory)]
        [AllowEmptyCollection()]
        [string[]]$Arguments
    )

    $result = Invoke-Process -FileName "git" -Arguments $Arguments -WorkingDirectory $Project
    if ($result.ExitCode -ne 0) {
        throw "Git failed: git $($Arguments -join ' ')`n$($result.Combined)"
    }

    return $result
}

function Invoke-RepositoryScript {
    param(
        [Parameter(Mandatory)]
        [string]$Name,

        [Parameter(Mandatory)]
        [AllowEmptyCollection()]
        [string[]]$Arguments,

        [hashtable]$Environment = @{}
    )

    $processArguments = @(
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        (Join-Path $ScriptsRoot $Name)
    ) + $Arguments

    return Invoke-Process -FileName $PowerShellExecutable -Arguments $processArguments -WorkingDirectory $RepositoryRoot -Environment $Environment
}

function New-FixtureRepository {
    $container = Join-Path ([System.IO.Path]::GetTempPath()) ("heracles-script-test-" + [Guid]::NewGuid().ToString("N"))
    $project = Join-Path $container "heracles"

    New-Item -ItemType Directory -Path $project -Force | Out-Null
    [void](Invoke-Git -Project $project -Arguments @("init"))
    [void](Invoke-Git -Project $project -Arguments @("config", "user.email", "tests@example.invalid"))
    [void](Invoke-Git -Project $project -Arguments @("config", "user.name", "Heracles Tests"))

    [System.IO.File]::WriteAllText((Join-Path $project ".gitignore"), ".scratch/`n")
    [System.IO.File]::WriteAllText((Join-Path $project "tracked.txt"), "original`n")
    [System.IO.File]::WriteAllText((Join-Path $project "delete.txt"), "delete-original`n")

    [void](Invoke-Git -Project $project -Arguments @("add", "."))
    [void](Invoke-Git -Project $project -Arguments @("commit", "-m", "fixture baseline"))

    return [pscustomobject]@{
        Container = $container
        Project = $project
    }
}

function New-ZipFromEntries {
    param(
        [Parameter(Mandatory)]
        [hashtable]$Entries,

        [Parameter(Mandatory)]
        [string]$ZipPath
    )

    $source = Join-Path ([System.IO.Path]::GetTempPath()) ("heracles-zip-source-" + [Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $source -Force | Out-Null

    try {
        foreach ($entry in $Entries.GetEnumerator()) {
            $target = Join-Path $source ([string]$entry.Key)
            $parent = Split-Path $target -Parent
            New-Item -ItemType Directory -Path $parent -Force | Out-Null
            [System.IO.File]::WriteAllText($target, [string]$entry.Value)
        }

        if (Test-Path -LiteralPath $ZipPath) {
            Remove-Item -LiteralPath $ZipPath -Force
        }

        [System.IO.Compression.ZipFile]::CreateFromDirectory($source, $ZipPath)
    }
    finally {
        Remove-Item -LiteralPath $source -Recurse -Force
    }
}

function New-MaliciousZip {
    param(
        [Parameter(Mandatory)]
        [string]$ZipPath,

        [Parameter(Mandatory)]
        [string]$EntryName
    )

    $stream = [System.IO.File]::Open($ZipPath, [System.IO.FileMode]::Create)

    try {
        $archive = [System.IO.Compression.ZipArchive]::new(
            $stream,
            [System.IO.Compression.ZipArchiveMode]::Create,
            $false
        )

        try {
            $entry = $archive.CreateEntry($EntryName)
            $writer = [System.IO.StreamWriter]::new($entry.Open())

            try {
                $writer.Write("malicious")
            }
            finally {
                $writer.Dispose()
            }
        }
        finally {
            $archive.Dispose()
        }
    }
    finally {
        $stream.Dispose()
    }
}

function Get-ZipEntries {
    param(
        [Parameter(Mandatory)]
        [string]$ZipPath
    )

    $archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)

    try {
        return @($archive.Entries | ForEach-Object { $_.FullName })
    }
    finally {
        $archive.Dispose()
    }
}

function Get-ZipEntryText {
    param(
        [Parameter(Mandatory)]
        [string]$ZipPath,

        [Parameter(Mandatory)]
        [string]$EntryName
    )

    $archive = [System.IO.Compression.ZipFile]::OpenRead($ZipPath)

    try {
        $entry = $archive.GetEntry($EntryName)
        if ($null -eq $entry) {
            throw "ZIP entry not found: $EntryName"
        }

        $reader = [System.IO.StreamReader]::new($entry.Open())
        try {
            return $reader.ReadToEnd()
        }
        finally {
            $reader.Dispose()
        }
    }
    finally {
        $archive.Dispose()
    }
}


function New-ReleaseFixture {
    param(
        [switch]$MissingLock,
        [switch]$MissingChangelogRelease
    )

    $root = Join-Path ([System.IO.Path]::GetTempPath()) ("heracles-release-test-" + [Guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $root -Force | Out-Null

    $packageJson = @{
        name = "heracles"
        private = $true
        version = "0.3.0"
        packageManager = "pnpm@10.33.0"
    } | ConvertTo-Json -Depth 4

    $pnpmLock = @'
lockfileVersion: '9.0'

settings:
  autoInstallPeers: true
  excludeLinksFromLockfile: false

importers:
  .: {}
'@

    $changelog = if ($MissingChangelogRelease) {
        "# Changelog`n`n## [Unreleased]`n"
    }
    else {
        @"
# Changelog

## [Unreleased]

## [0.3.0] - 2026-09-02

- Fixture release.

[Unreleased]: https://github.com/TommyMoonn/heracles/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/TommyMoonn/heracles/compare/v0.2.0...v0.3.0
"@
    }

    [System.IO.File]::WriteAllText((Join-Path $root "package.json"), "$packageJson`n")
    if (-not $MissingLock) {
        [System.IO.File]::WriteAllText((Join-Path $root "pnpm-lock.yaml"), "$pnpmLock`n")
    }
    [System.IO.File]::WriteAllText((Join-Path $root "CHANGELOG.md"), $changelog)

    return $root
}

function Invoke-TestCase {
    param(
        [Parameter(Mandatory)]
        [string]$Name,

        [Parameter(Mandatory)]
        [scriptblock]$Body
    )

    try {
        & $Body
        Write-Host "PASS $Name"
    }
    catch {
        $script:FailureCount++
        Write-Host "FAIL $Name"
        Write-Host $_
    }
}

Invoke-TestCase "canonical script entry points only" {
    foreach ($required in @(
        "Cli.Common.ps1",
        "apply-changes.ps1",
        "package-changes.ps1",
        "restore-changes.ps1",
        "review-changes.ps1",
        "zip-project.ps1",
        "clean-generated.ps1",
        "set-version.ps1",
        "check-release.ps1",
        "README.md"
    )) {
        Assert-True -Condition (Test-Path -LiteralPath (Join-Path $ScriptsRoot $required) -PathType Leaf) -Message "Missing script file: $required"
    }

    foreach ($legacy in @(
        "apply-chatgpt-zip.ps1",
        "package-changed-files.ps1",
        "restore-chatgpt-import.ps1"
    )) {
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path $ScriptsRoot $legacy)) -Message "Legacy wrapper must not exist: $legacy"
    }
}

Invoke-TestCase "package includes tracked untracked and deletion manifest but not ignored work" {
    $fixture = New-FixtureRepository

    try {
        [System.IO.File]::WriteAllText((Join-Path $fixture.Project "tracked.txt"), "modified`n")
        Remove-Item -LiteralPath (Join-Path $fixture.Project "delete.txt") -Force
        [System.IO.File]::WriteAllText((Join-Path $fixture.Project "untracked.txt"), "new`n")
        New-Item -ItemType Directory -Path (Join-Path $fixture.Project ".scratch") | Out-Null
        [System.IO.File]::WriteAllText((Join-Path (Join-Path $fixture.Project ".scratch") "ignored.txt"), "ignored`n")

        $output = Join-Path $fixture.Container "heracles-phase-changed-files.zip"
        $result = Invoke-RepositoryScript -Name "package-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--output",
            $output
        )

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined

        $entries = @(Get-ZipEntries -ZipPath $output)
        Assert-True -Condition ($entries -contains "tracked.txt") -Message "Modified tracked file was not packaged."
        Assert-True -Condition ($entries -contains "untracked.txt") -Message "Untracked non-ignored file was not packaged."
        Assert-True -Condition ($entries -contains ".chatgpt-delete-manifest.txt") -Message "Deletion manifest was not packaged."
        Assert-True -Condition ($entries -contains ".heracles-change-package.json") -Message "New package is missing provenance metadata."

        $provenance = Get-ZipEntryText -ZipPath $output -EntryName ".heracles-change-package.json" | ConvertFrom-Json
        Assert-Equal -Expected "Heracles" -Actual $provenance.projectName -Message "The package project identity is incorrect."
        Assert-Equal -Expected "heracles-change-package" -Actual $provenance.packageKind -Message "Unexpected package kind."
        Assert-Equal -Expected 2 -Actual $provenance.includedFiles -Message "The provenance file count is incorrect."
        Assert-Equal -Expected 1 -Actual $provenance.deletedPaths -Message "The provenance deletion count is incorrect."
        Assert-True -Condition ($provenance.sourceCommit -match '^[0-9a-f]{40,64}$') -Message "The package is missing a source commit."
        Assert-False -Condition (@($entries | Where-Object { $_ -match '(^|/)\.git(/|$)' }).Count -gt 0) -Message ".git content leaked into package."
        Assert-False -Condition (@($entries | Where-Object { $_ -match '(^|/)\.scratch(/|$)' }).Count -gt 0) -Message "Ignored local work leaked into package."

        $manifest = Get-ZipEntryText -ZipPath $output -EntryName ".chatgpt-delete-manifest.txt"
        Assert-Contains -Text $manifest -ExpectedSubstring "delete.txt" -Message "Tracked deletion was not represented."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "newest Heracles ZIP uses modification time and dry run changes nothing" {
    $fixture = New-FixtureRepository

    try {
        $downloads = Join-Path $fixture.Container "Downloads"
        New-Item -ItemType Directory -Path $downloads | Out-Null

        $older = Join-Path $downloads "heracles-phase.zip"
        $newer = Join-Path $downloads "heracles-phase (2).zip"
        New-ZipFromEntries -Entries @{ "selected.txt" = "older`n" } -ZipPath $older
        New-ZipFromEntries -Entries @{ "selected.txt" = "newer`n" } -ZipPath $newer

        [System.IO.File]::SetLastWriteTimeUtc($older, [DateTime]::UtcNow.AddMinutes(-2))
        [System.IO.File]::SetLastWriteTimeUtc($newer, [DateTime]::UtcNow.AddSeconds(-10))

        $result = Invoke-RepositoryScript -Name "apply-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--downloads",
            $downloads,
            "--dry-run"
        )

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined
        Assert-Contains -Text $result.StdOut -ExpectedSubstring $newer -Message "Newest browser-duplicate ZIP was not selected."
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path $fixture.Project "selected.txt")) -Message "Dry run modified the project."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "apply rejects dirty tracked tree" {
    $fixture = New-FixtureRepository

    try {
        [System.IO.File]::WriteAllText((Join-Path $fixture.Project "tracked.txt"), "dirty`n")
        $zip = Join-Path $fixture.Container "heracles-change.zip"
        New-ZipFromEntries -Entries @{ "new.txt" = "new`n" } -ZipPath $zip

        $result = Invoke-RepositoryScript -Name "apply-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--zip",
            $zip
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Dirty tracked tree should have been rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "working tree is not clean" -Message "Dirty-tree rejection was not reported."
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path $fixture.Project "new.txt")) -Message "Rejected apply still mutated the project."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "apply backup can be restored by newest backup selection" {
    $fixture = New-FixtureRepository

    try {
        $zip = Join-Path $fixture.Container "heracles-change.zip"
        New-ZipFromEntries -Entries @{
            "tracked.txt" = "replacement`n"
            ".chatgpt-delete-manifest.txt" = "delete.txt`n"
        } -ZipPath $zip

        $localAppData = Join-Path $fixture.Container "local-app-data"
        $environment = @{ LOCALAPPDATA = $localAppData }

        $apply = Invoke-RepositoryScript -Name "apply-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--zip",
            $zip
        ) -Environment $environment

        Assert-Equal -Expected 0 -Actual $apply.ExitCode -Message $apply.Combined
        Assert-Equal -Expected "replacement`n" -Actual ([System.IO.File]::ReadAllText((Join-Path $fixture.Project "tracked.txt"))) -Message "Tracked file was not replaced."
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path $fixture.Project "delete.txt")) -Message "Deletion manifest was not applied."

        $backupBase = Join-Path (Join-Path (Join-Path $localAppData "Heracles") "ChangeImports") "heracles"
        $backups = @(Get-ChildItem -LiteralPath $backupBase -Directory)
        Assert-Equal -Expected 1 -Actual $backups.Count -Message "Expected one import backup."

        $backup = $backups[0].FullName
        Assert-Equal -Expected "original`n" -Actual ([System.IO.File]::ReadAllText((Join-Path $backup "tracked.txt"))) -Message "Overwritten file backup is wrong."
        Assert-Equal -Expected "delete-original`n" -Actual ([System.IO.File]::ReadAllText((Join-Path $backup "delete.txt"))) -Message "Deleted file backup is wrong."

        $fakeOlder = Join-Path $backupBase "99999999-235959-999"
        New-Item -ItemType Directory -Path $fakeOlder | Out-Null
        [System.IO.File]::WriteAllText((Join-Path $fakeOlder "tracked.txt"), "wrong-backup`n")
        [System.IO.Directory]::SetLastWriteTimeUtc($fakeOlder, [DateTime]::UtcNow.AddHours(-1))

        [System.IO.File]::WriteAllText((Join-Path $fixture.Project "tracked.txt"), "after-import-edit`n")
        $restore = Invoke-RepositoryScript -Name "restore-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project
        ) -Environment $environment

        Assert-Equal -Expected 0 -Actual $restore.ExitCode -Message $restore.Combined
        Assert-Equal -Expected "original`n" -Actual ([System.IO.File]::ReadAllText((Join-Path $fixture.Project "tracked.txt"))) -Message "Newest backup was not restored."
        Assert-Equal -Expected "delete-original`n" -Actual ([System.IO.File]::ReadAllText((Join-Path $fixture.Project "delete.txt"))) -Message "Deleted file was not restored."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "restore supports explicit backup" {
    $fixture = New-FixtureRepository

    try {
        $backup = Join-Path $fixture.Container "explicit-backup"
        New-Item -ItemType Directory -Path $backup | Out-Null
        [System.IO.File]::WriteAllText((Join-Path $backup "tracked.txt"), "explicit`n")
        [System.IO.File]::WriteAllText((Join-Path $fixture.Project "tracked.txt"), "changed`n")

        $result = Invoke-RepositoryScript -Name "restore-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--backup",
            $backup
        )

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined
        Assert-Equal -Expected "explicit`n" -Actual ([System.IO.File]::ReadAllText((Join-Path $fixture.Project "tracked.txt"))) -Message "Explicit backup was not restored."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "apply no-backup suppresses backup creation" {
    $fixture = New-FixtureRepository

    try {
        $zip = Join-Path $fixture.Container "heracles-no-backup.zip"
        New-ZipFromEntries -Entries @{ "tracked.txt" = "replacement`n" } -ZipPath $zip

        $localAppData = Join-Path $fixture.Container "local-app-data"
        $result = Invoke-RepositoryScript -Name "apply-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--zip",
            $zip,
            "--no-backup"
        ) -Environment @{ LOCALAPPDATA = $localAppData }

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined
        Assert-Equal -Expected "replacement`n" -Actual ([System.IO.File]::ReadAllText((Join-Path $fixture.Project "tracked.txt"))) -Message "Apply did not copy replacement."
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path (Join-Path (Join-Path $localAppData "Heracles") "ChangeImports") "heracles")) -Message "--no-backup still created a backup."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "apply rejects archive traversal before extraction" {
    $fixture = New-FixtureRepository

    try {
        $zip = Join-Path $fixture.Container "heracles-malicious.zip"
        New-MaliciousZip -ZipPath $zip -EntryName "../outside.txt"

        $result = Invoke-RepositoryScript -Name "apply-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--zip",
            $zip
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Traversal archive should have been rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "Unsafe archive entry" -Message "Traversal rejection was not reported."
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path $fixture.Container "outside.txt")) -Message "Traversal archive escaped the extraction root."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "restore refuses .git backup content" {
    $fixture = New-FixtureRepository

    try {
        $backup = Join-Path $fixture.Container "unsafe-backup"
        $unsafeGit = Join-Path $backup ".git"
        New-Item -ItemType Directory -Path $unsafeGit -Force | Out-Null
        [System.IO.File]::WriteAllText((Join-Path $unsafeGit "config"), "unsafe`n")

        $gitConfigPath = Join-Path (Join-Path $fixture.Project ".git") "config"
        $before = [System.IO.File]::ReadAllText($gitConfigPath)

        $result = Invoke-RepositoryScript -Name "restore-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--backup",
            $backup
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Unsafe .git backup should have been rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "Refusing to restore .git content" -Message "Unsafe backup rejection was not reported."
        Assert-Equal -Expected $before -Actual ([System.IO.File]::ReadAllText($gitConfigPath)) -Message ".git content was modified by restore."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "apply rejects unsafe .git deletion manifest target" {
    $fixture = New-FixtureRepository

    try {
        $zip = Join-Path $fixture.Container "heracles-malicious-delete.zip"
        New-ZipFromEntries -Entries @{
            ".chatgpt-delete-manifest.txt" = ".git/config`n"
        } -ZipPath $zip

        $gitConfigPath = Join-Path (Join-Path $fixture.Project ".git") "config"
        $before = [System.IO.File]::ReadAllText($gitConfigPath)

        $result = Invoke-RepositoryScript -Name "apply-changes.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--zip",
            $zip
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Unsafe deletion target should have been rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "The importer will not modify .git" -Message "Unsafe deletion rejection was not reported."
        Assert-Equal -Expected $before -Actual ([System.IO.File]::ReadAllText($gitConfigPath)) -Message ".git content was modified."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}


Invoke-TestCase "repo ZIP exports only committed files and records its commit" {
    $fixture = New-FixtureRepository
    try {
        $fixtureScripts = Join-Path $fixture.Project "scripts"
        New-Item -ItemType Directory -Path $fixtureScripts -Force | Out-Null
        Copy-Item -LiteralPath (Join-Path $ScriptsRoot "Cli.Common.ps1") -Destination (Join-Path $fixtureScripts "Cli.Common.ps1")
        Copy-Item -LiteralPath (Join-Path $ScriptsRoot "zip-project.ps1") -Destination (Join-Path $fixtureScripts "zip-project.ps1")
        New-Item -ItemType Directory -Path (Join-Path $fixture.Project ".plans") | Out-Null
        [System.IO.File]::WriteAllText((Join-Path $fixture.Project ".plans/work.md"), "local")
        [System.IO.File]::WriteAllText((Join-Path $fixture.Project "untracked.txt"), "untracked")

        $result = Invoke-Process -FileName $PowerShellExecutable -Arguments @(
            "-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
            (Join-Path $fixtureScripts "zip-project.ps1"), "--mode", "repo"
        ) -WorkingDirectory $fixture.Project
        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined

        $archives = @(Get-ChildItem -LiteralPath $fixture.Container -File -Filter 'heracles-repo*.zip')
        Assert-Equal -Expected 1 -Actual $archives.Count -Message "Expected exactly one repo export."
        $entries = @(Get-ZipEntries -ZipPath $archives[0].FullName)
        Assert-True -Condition ($entries -contains 'tracked.txt') -Message "Committed file missing from repo archive."
        Assert-True -Condition ($entries -contains 'EXPORT_MANIFEST.json') -Message "Repo archive manifest is missing."
        Assert-False -Condition ($entries -contains 'untracked.txt') -Message "Repo export included an untracked file."
        Assert-False -Condition ($entries -contains '.plans/work.md') -Message "Repo export included local planning data."
        $manifest = Get-ZipEntryText -ZipPath $archives[0].FullName -EntryName 'EXPORT_MANIFEST.json' | ConvertFrom-Json
        $head = (Invoke-Git -Project $fixture.Project -Arguments @('rev-parse', 'HEAD')).StdOut.Trim()
        Assert-Equal -Expected 'repo' -Actual $manifest.exportMode -Message "Repo export mode is wrong."
        Assert-Equal -Expected $head -Actual $manifest.sourceCommit -Message "Repo export source commit differs from HEAD."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "apply rejects provenance from a different project" {
    $fixture = New-FixtureRepository
    try {
        $zip = Join-Path $fixture.Container 'foreign-package.zip'
        $manifest = [ordered]@{
            schemaVersion = 1
            packageKind = 'heracles-change-package'
            projectName = 'Archeion'
            sourceCommit = 'a' * 40
            trackedOnly = $false
            includedFiles = 1
            deletedPaths = 0
            createdAt = [DateTime]::UtcNow.ToString('o')
        } | ConvertTo-Json
        New-ZipFromEntries -ZipPath $zip -Entries @{
            'foreign.txt' = "unexpected"
            '.heracles-change-package.json' = $manifest
        }
        $result = Invoke-RepositoryScript -Name 'apply-changes.ps1' -Arguments @(
            '--project', $fixture.Project, '--zip', $zip
        )
        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Foreign project provenance was accepted."
        Assert-Contains -Text $result.Combined -ExpectedSubstring 'different project' -Message "Foreign package rejection was not explained."
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path $fixture.Project 'foreign.txt')) -Message "Foreign package mutated the target."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "workspace ZIP includes local project context and excludes generated output" {
    $fixture = New-FixtureRepository

    try {
        Copy-Item -LiteralPath (Join-Path $RepositoryRoot ".zipignore") -Destination (Join-Path $fixture.Project ".zipignore") -Force

        $fixtureScripts = Join-Path $fixture.Project "scripts"
        New-Item -ItemType Directory -Path $fixtureScripts -Force | Out-Null
        Copy-Item -LiteralPath (Join-Path $ScriptsRoot "Cli.Common.ps1") -Destination (Join-Path $fixtureScripts "Cli.Common.ps1") -Force
        Copy-Item -LiteralPath (Join-Path $ScriptsRoot "zip-project.ps1") -Destination (Join-Path $fixtureScripts "zip-project.ps1") -Force

        foreach ($relativePath in @(
            ".project/spec.md",
            ".planning/plan.md",
            ".dev/scripts/helper.ps1",
            ".dev/chatgpt/bundles/generated.txt",
            ".project/v0.1.0/0.1.0.55/browser-evidence/desktop.png",
            ".scratch/note.txt",
            "node_modules/pkg/index.js",
            "dist/index.html",
            "coverage/coverage.json",
            "debug.log",
            ".env.example",
            ".env.local",
            "nested.zip"
        )) {
            $fullPath = Join-Path $fixture.Project $relativePath
            $parent = Split-Path $fullPath -Parent
            New-Item -ItemType Directory -Path $parent -Force | Out-Null
            [System.IO.File]::WriteAllText($fullPath, "$relativePath`n")
        }

        $result = Invoke-Process -FileName $PowerShellExecutable -Arguments @(
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            (Join-Path $fixtureScripts "zip-project.ps1"),
            "--mode",
            "workspace"
        ) -WorkingDirectory $fixture.Project

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined

        $archives = @(Get-ChildItem -LiteralPath $fixture.Container -File -Filter "heracles*.zip")
        Assert-Equal -Expected 1 -Actual $archives.Count -Message "Expected exactly one full-project ZIP."
        Assert-True -Condition ($archives[0].Name -match '^heracles-workspace\(\d{10}\)\.zip$') -Message "Workspace ZIP name does not follow heracles-workspace(yyMMddHHmm).zip: $($archives[0].Name)"

        $entries = @(Get-ZipEntries -ZipPath $archives[0].FullName | ForEach-Object { $_.Replace('\', '/') })
        foreach ($required in @(
            ".project/spec.md",
            ".planning/plan.md",
            ".dev/scripts/helper.ps1",
            ".env.example",
            "tracked.txt",
            "scripts/zip-project.ps1",
            "EXPORT_MANIFEST.json"
        )) {
            Assert-True -Condition ($entries -contains $required) -Message "Required upload context was not packaged: $required"
        }

        $exportManifest = Get-ZipEntryText -ZipPath $archives[0].FullName -EntryName "EXPORT_MANIFEST.json" | ConvertFrom-Json
        Assert-Equal -Expected "workspace" -Actual $exportManifest.exportMode -Message "Workspace export mode is wrong."
        Assert-True -Condition ([bool]$exportManifest.includedLocalOnly.project) -Message "Workspace export manifest did not flag included .project files."
        Assert-True -Condition ([bool]$exportManifest.includedLocalOnly.development) -Message "Workspace export manifest did not flag included .dev files."

        foreach ($excludedPattern in @(
            '(^|/)\.git(/|$)',
            '(^|/)node_modules(/|$)',
            '(^|/)dist(/|$)',
            '(^|/)coverage(/|$)',
            '(^|/)\.scratch(/|$)',
            '(^|/)\.dev/chatgpt/bundles(/|$)',
            '(^|/)debug\.log$',
            '(^|/)\.env\.local$',
            '(^|/)nested\.zip$',
            '(^|/)browser-evidence(/|$)'
        )) {
            Assert-False -Condition (@($entries | Where-Object { $_ -match $excludedPattern }).Count -gt 0) -Message "Excluded upload content leaked into project ZIP: $excludedPattern"
        }
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "cleanup dry run reports generated targets without deleting them" {
    $fixture = New-FixtureRepository

    try {
        foreach ($relativePath in @(
            "dist/app.js",
            "coverage/coverage.json",
            ".eslintcache",
            ".vite/cache.bin",
            "node_modules/.vite/cache.bin",
            "node_modules/.tmp/tsconfig.app.tsbuildinfo",
            "node_modules/pkg/index.js"
        )) {
            $fullPath = Join-Path $fixture.Project $relativePath
            $parent = Split-Path $fullPath -Parent
            New-Item -ItemType Directory -Path $parent -Force | Out-Null
            [System.IO.File]::WriteAllText($fullPath, "generated`n")
        }

        $result = Invoke-RepositoryScript -Name "clean-generated.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--all",
            "--dry-run"
        )

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined
        Assert-Contains -Text $result.StdOut -ExpectedSubstring "WOULD REMOVE" -Message "Cleanup dry run did not report targets."
        Assert-Contains -Text $result.StdOut -ExpectedSubstring "node_modules" -Message "--all did not include dependency cleanup."
        Assert-True -Condition (Test-Path -LiteralPath (Join-Path $fixture.Project "dist/app.js")) -Message "Dry run removed build output."
        Assert-True -Condition (Test-Path -LiteralPath (Join-Path $fixture.Project "node_modules/pkg/index.js")) -Message "Dry run removed dependencies."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}

Invoke-TestCase "cleanup refuses tracked generated content unless forced" {
    $fixture = New-FixtureRepository

    try {
        $trackedOutput = Join-Path $fixture.Project "dist/tracked-output.txt"
        New-Item -ItemType Directory -Path (Split-Path $trackedOutput -Parent) -Force | Out-Null
        [System.IO.File]::WriteAllText($trackedOutput, "tracked generated output`n")
        [void](Invoke-Git -Project $fixture.Project -Arguments @("add", "dist/tracked-output.txt"))
        [void](Invoke-Git -Project $fixture.Project -Arguments @("commit", "-m", "track generated fixture"))

        $rejected = Invoke-RepositoryScript -Name "clean-generated.ps1" -Arguments @(
            "--project",
            $fixture.Project
        )

        Assert-True -Condition ($rejected.ExitCode -ne 0) -Message "Tracked generated output should have blocked cleanup."
        Assert-Contains -Text $rejected.Combined -ExpectedSubstring "contains tracked files" -Message "Tracked-file protection was not reported."
        Assert-True -Condition (Test-Path -LiteralPath $trackedOutput) -Message "Rejected cleanup still deleted tracked output."

        $forced = Invoke-RepositoryScript -Name "clean-generated.ps1" -Arguments @(
            "--project",
            $fixture.Project,
            "--force"
        )

        Assert-Equal -Expected 0 -Actual $forced.ExitCode -Message $forced.Combined
        Assert-False -Condition (Test-Path -LiteralPath (Join-Path $fixture.Project "dist")) -Message "Forced cleanup did not remove the selected tracked target."
    }
    finally {
        Remove-Item -LiteralPath $fixture.Container -Recurse -Force
    }
}


Invoke-TestCase "release check validates pnpm lock tag and changelog metadata" {
    $root = New-ReleaseFixture

    try {
        $result = Invoke-RepositoryScript -Name "check-release.ps1" -Arguments @(
            "--project",
            $root,
            "--tag",
            "v0.3.0",
            "--require-changelog"
        )

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined
        Assert-Contains -Text $result.StdOut -ExpectedSubstring "Release configuration is valid." -Message "Release validation did not report success."
        Assert-Contains -Text $result.StdOut -ExpectedSubstring "v0.3.0" -Message "Release validation did not report the validated tag."
    }
    finally {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}

Invoke-TestCase "release check rejects obsolete npm lockfile" {
    $root = New-ReleaseFixture
    try {
        [System.IO.File]::WriteAllText((Join-Path $root "package-lock.json"), "{}")
        $result = Invoke-RepositoryScript -Name "check-release.ps1" -Arguments @("--project", $root)
        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Obsolete npm lockfile should be rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "package-lock.json is obsolete" -Message "Legacy lockfile was not reported."
    }
    finally {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}

Invoke-TestCase "release check rejects tag version mismatch" {
    $root = New-ReleaseFixture

    try {
        $result = Invoke-RepositoryScript -Name "check-release.ps1" -Arguments @(
            "--project",
            $root,
            "--tag",
            "v0.4.0"
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Mismatched release tag should have been rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "does not match version '0.3.0'" -Message "Tag mismatch did not report the current version."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "'v0.3.0'" -Message "Tag mismatch did not report the expected tag."
    }
    finally {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}

Invoke-TestCase "release check requires matching changelog metadata when requested" {
    $root = New-ReleaseFixture -MissingChangelogRelease

    try {
        $result = Invoke-RepositoryScript -Name "check-release.ps1" -Arguments @(
            "--project",
            $root,
            "--require-changelog"
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Missing release changelog entry should have been rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "dated [0.3.0] release section" -Message "Missing changelog section was not reported."
    }
    finally {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}

Invoke-TestCase "set version updates package but preserves pnpm lock" {
    $root = New-ReleaseFixture

    try {
        $originalLock = [System.IO.File]::ReadAllText((Join-Path $root "pnpm-lock.yaml"))
        $result = Invoke-RepositoryScript -Name "set-version.ps1" -Arguments @(
            "0.4.0-beta.1",
            "--project",
            $root
        )

        Assert-Equal -Expected 0 -Actual $result.ExitCode -Message $result.Combined
        Assert-Contains -Text $result.StdOut -ExpectedSubstring "Updated Heracles to version 0.4.0-beta.1." -Message "Version update did not report success."

        $packageJson = Get-Content -Raw -LiteralPath (Join-Path $root "package.json") | ConvertFrom-Json
        $pnpmLock = [System.IO.File]::ReadAllText((Join-Path $root "pnpm-lock.yaml"))

        Assert-Equal -Expected "0.4.0-beta.1" -Actual ([string]$packageJson.version) -Message "package.json version was not updated."
        Assert-Equal -Expected $originalLock -Actual $pnpmLock -Message "pnpm-lock.yaml was unexpectedly modified."
    }
    finally {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}

Invoke-TestCase "invalid version input leaves release files unchanged" {
    $root = New-ReleaseFixture

    try {
        $packagePath = Join-Path $root "package.json"
        $lockPath = Join-Path $root "pnpm-lock.yaml"
        $packageBefore = [System.IO.File]::ReadAllText($packagePath)
        $lockBefore = [System.IO.File]::ReadAllText($lockPath)

        $result = Invoke-RepositoryScript -Name "set-version.ps1" -Arguments @(
            "01.4.0",
            "--project",
            $root
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Invalid semantic version should have been rejected."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "valid semantic version" -Message "Invalid version rejection was not reported."
        Assert-Equal -Expected $packageBefore -Actual ([System.IO.File]::ReadAllText($packagePath)) -Message "Invalid version changed package.json."
        Assert-Equal -Expected $lockBefore -Actual ([System.IO.File]::ReadAllText($lockPath)) -Message "Invalid version changed pnpm-lock.yaml."
    }
    finally {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}

Invoke-TestCase "set version restores package on post-update validation failure" {
    $root = New-ReleaseFixture -MissingLock

    try {
        $packagePath = Join-Path $root "package.json"
        $lockPath = Join-Path $root "pnpm-lock.yaml"
        $packageBefore = [System.IO.File]::ReadAllText($packagePath)
        Assert-False -Condition (Test-Path -LiteralPath $lockPath) -Message "Missing-lock fixture unexpectedly has a lockfile."

        $result = Invoke-RepositoryScript -Name "set-version.ps1" -Arguments @(
            "0.4.0",
            "--project",
            $root
        )

        Assert-True -Condition ($result.ExitCode -ne 0) -Message "Post-update validation failure should have failed the transaction."
        Assert-Contains -Text $result.Combined -ExpectedSubstring "pnpm-lock.yaml" -Message "Post-update validation failure was not reported."
        Assert-Equal -Expected $packageBefore -Actual ([System.IO.File]::ReadAllText($packagePath)) -Message "Failed transaction did not restore package.json exactly."
        Assert-False -Condition (Test-Path -LiteralPath $lockPath) -Message "Failed transaction created a pnpm-lock.yaml."
    }
    finally {
        Remove-Item -LiteralPath $root -Recurse -Force
    }
}

if ($script:FailureCount -gt 0) {
    Write-Host ""
    Write-Host "$script:FailureCount repository script test(s) failed."
    exit 1
}

Write-Host ""
Write-Host "All repository script tests passed."
