@echo off
title Build Mango Deliverables on this PC
cd /d "%~dp0"
echo.
echo  You normally do NOT need this any more: the app updates itself from GitHub.
echo  This builds it here on the PC instead (3-10 minutes), e.g. to test a change
echo  before it goes online. Close the app first.
echo.
if not exist ".updater-key\mango-updater.key" goto nokey
set /p TAURI_SIGNING_PRIVATE_KEY=<".updater-key\mango-updater.key"
set /p TAURI_SIGNING_PRIVATE_KEY_PASSWORD=<".updater-key\mango-updater.password"
call pnpm install
if errorlevel 1 goto failed
call pnpm tauri build
if errorlevel 1 goto failed

set "INSTALLER="
for /f "delims=" %%F in ('dir /b /o:d "src-tauri\target\release\bundle\nsis\*-setup.exe" 2^>nul') do set "INSTALLER=src-tauri\target\release\bundle\nsis\%%F"
if not defined INSTALLER goto failed

echo.
echo  Build done. Opening the installer: click Next / Install.
start "" "%INSTALLER%"
timeout /t 5 >nul
exit /b 0

:nokey
echo  The update key folder (.updater-key) is missing, so this PC can not build.
echo  Ask Claude, or just use the auto-updates instead.
pause
exit /b 1

:failed
echo.
echo  Something went wrong. Take a screenshot of this window and send it to Claude.
pause
