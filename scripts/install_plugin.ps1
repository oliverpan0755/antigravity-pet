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

# Write current machine's absolute node.exe path into sidecar.json so Sidecar never misses user-level Node
$NodeExe = (Get-Command node -ErrorAction SilentlyContinue).Source
if ($NodeExe) {
    $SidecarJsonPath = Join-Path $ProjectRoot "sidecars\pet-bridge\sidecar.json"
    if (Test-Path $SidecarJsonPath) {
        $sc = Get-Content $SidecarJsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
        $sc.command = ($NodeExe -replace '\\', '/')
        ($sc | ConvertTo-Json -Depth 6) | Set-Content -Path $SidecarJsonPath -Encoding UTF8
    }
}

# Use Directory Junction (does not require Administrator privileges on Windows)
New-Item -ItemType Junction -Path $TargetLink -Target $ProjectRoot | Out-Null
Write-Host "[OK] Linked plugin: $TargetLink -> $ProjectRoot" -ForegroundColor Green
Write-Host "Antigravity will automatically discover the 'antigravity-pet' plugin and its Sidecar control panel."
