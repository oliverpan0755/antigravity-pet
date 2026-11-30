@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ========================================================
echo   Antigravity Pet · 粉金异瞳 Gemini 猫娘桌宠 一键安装启动
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js 18+：https://nodejs.org/
    pause
    exit /b 1
)

if not exist "node_modules\electron\dist\electron.exe" (
    echo [1/3] 首次运行，正在通过高速镜像安装 Electron 运行环境...
    set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
    call npm install
    if not exist "node_modules\electron\dist\electron.exe" (
        echo [提示] 正在补全 Electron 二进制文件...
        node node_modules\electron\install.js
    )
) else (
    echo [1/3] Electron 运行环境已就绪，跳过安装。
)

echo [2/3] 正在注册为 Antigravity 插件（零侵入客户端）...
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\install_plugin.ps1"

echo [3/3] 正在启动 Gemini 猫娘桌宠...
call "启动Gemini猫娘桌宠.bat"
echo.
echo [完成] 猫娘已降落桌面！右键点击她可打开全部玩法菜单。
timeout /t 3 /nobreak >nul
