@echo off
cd /d "%~dp0"

echo ==========================================
echo      What Chord - One-Click Builder
echo ==========================================

echo [0/3] Cleaning previous builds...
if exist dist rmdir /s /q dist
if exist release rmdir /s /q release

echo [1/3] Setting up download mirrors for China...
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
set ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/

echo [2/3] Installing dependencies...
call npm install

echo [3/3] Building Windows Installer (Setup.exe)...
call npm run electron:build

echo.
echo ==========================================
echo Build finished! 
echo Please check the 'release' folder for the Setup.exe file.
echo ==========================================
pause
