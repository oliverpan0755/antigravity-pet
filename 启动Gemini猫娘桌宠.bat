@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [Antigravity Pet] 正在清理旧实例并启动最新 Gemini 猫娘桌宠...
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*antigravity-pet*server.cjs*') -or ($_.Name -eq 'electron.exe' -and $_.CommandLine -like '*antigravity-pet*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
timeout /t 1 /nobreak >nul
set ANTIGRAVITY_PET_MANUAL=1
start "AntigravityPetBridge" /MIN node sidecars\pet-bridge\server.cjs
timeout /t 1 /nobreak >nul
start "" node_modules\electron\dist\electron.exe runtime\main.js
