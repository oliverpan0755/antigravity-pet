$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$PluginsDir = Join-Path $env:USERPROFILE ".gemini\config\plugins"
$TargetLink = Join-Path $PluginsDir "antigravity-pet"

New-Item -ItemType Directory -Force -Path $PluginsDir | Out-Null

if (Test-Path $TargetLink) {
    $item = Get-Item $TargetLink -Force
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) {
        cmd /c rmdir "`"$TargetLink`"" | Out-Null
    } else {
        Remove-Item -Recurse -Force $TargetLink
    }
}

# Use Directory Junction (does not require Administrator privileges on Windows)
New-Item -ItemType Junction -Path $TargetLink -Target $ProjectRoot | Out-Null
Write-Host "[OK] Linked plugin: $TargetLink -> $ProjectRoot" -ForegroundColor Green
Write-Host "Antigravity will automatically discover the 'antigravity-pet' plugin and its Sidecar control panel."
