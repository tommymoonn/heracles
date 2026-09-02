#requires -Version 7.0

function ConvertTo-CliBoolean {
    param(
        [Parameter(Mandatory)]
        [object]$Value,

        [Parameter(Mandatory)]
        [string]$OptionName
    )

    if ($Value -is [bool]) {
        return $Value
    }

    switch (([string]$Value).Trim().ToLowerInvariant()) {
        "true" { return $true }
        "1" { return $true }
        "yes" { return $true }
        "false" { return $false }
        "0" { return $false }
        "no" { return $false }
        default { throw "Option '$OptionName' expects a boolean value." }
    }
}

function ConvertFrom-CliArguments {
    param(
        [Parameter(Mandatory)]
        [AllowEmptyCollection()]
        [object[]]$Arguments,

        [Parameter(Mandatory)]
        [hashtable]$OptionSpecs,

        [string[]]$Positionals = @()
    )

    $result = [ordered]@{ help = $false }
    $aliases = @{}
    $seen = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)

    foreach ($name in $OptionSpecs.Keys) {
        $spec = $OptionSpecs[$name]
        $kind = if ($spec.ContainsKey("Kind")) { [string]$spec["Kind"] } else { "Value" }

        if ($spec.ContainsKey("Default")) {
            $result[$name] = $spec["Default"]
        }
        elseif ($kind -eq "Switch") {
            $result[$name] = $false
        }
        else {
            $result[$name] = $null
        }

        $optionAliases = @("--$name")
        if ($spec.ContainsKey("Aliases")) {
            $optionAliases += @($spec["Aliases"])
        }

        foreach ($alias in $optionAliases) {
            $normalizedAlias = ([string]$alias).ToLowerInvariant()
            if ($aliases.ContainsKey($normalizedAlias)) {
                throw "CLI alias '$alias' is configured more than once."
            }

            $aliases[$normalizedAlias] = $name
        }
    }

    $positionIndex = 0
    $parseOptions = $true

    for ($index = 0; $index -lt $Arguments.Count; $index++) {
        $token = [string]$Arguments[$index]

        if ($parseOptions -and $token -eq "--") {
            $parseOptions = $false
            continue
        }

        if ($parseOptions -and @("--help", "-h") -contains $token) {
            $result["help"] = $true
            continue
        }

        $optionToken = $token
        $attachedValue = $null
        $hasAttachedValue = $false

        if ($parseOptions -and $token.StartsWith("-")) {
            $separatorIndex = $token.IndexOf("=")
            if ($separatorIndex -gt 0) {
                $optionToken = $token.Substring(0, $separatorIndex)
                $attachedValue = $token.Substring($separatorIndex + 1)
                $hasAttachedValue = $true
            }

            $normalizedOption = $optionToken.ToLowerInvariant()
            if (-not $aliases.ContainsKey($normalizedOption)) {
                throw "Unknown option '$optionToken'. Run with --help to see supported options."
            }

            $name = [string]$aliases[$normalizedOption]
            $spec = $OptionSpecs[$name]
            $kind = if ($spec.ContainsKey("Kind")) { [string]$spec["Kind"] } else { "Value" }

            if ($kind -eq "Switch") {
                $result[$name] = if ($hasAttachedValue) {
                    ConvertTo-CliBoolean -Value $attachedValue -OptionName $optionToken
                }
                else {
                    $true
                }
                [void]$seen.Add($name)
                continue
            }

            if ($seen.Contains($name)) {
                throw "Option '$optionToken' was provided more than once."
            }

            if (-not $hasAttachedValue) {
                if (($index + 1) -ge $Arguments.Count) {
                    throw "Option '$optionToken' requires a value."
                }

                $index++
                $attachedValue = $Arguments[$index]
            }

            $result[$name] = $attachedValue
            [void]$seen.Add($name)
            continue
        }

        if ($positionIndex -ge $Positionals.Count) {
            throw "Unexpected positional argument '$token'. Run with --help to see usage."
        }

        $name = $Positionals[$positionIndex]
        $positionIndex++

        if ($seen.Contains($name)) {
            throw "Argument '$name' was provided both positionally and by option."
        }

        $result[$name] = $Arguments[$index]
        [void]$seen.Add($name)
    }

    return ,$result
}

function Write-CliHelp {
    param(
        [Parameter(Mandatory)]
        [string]$Text
    )

    Write-Host $Text.Trim()
}
