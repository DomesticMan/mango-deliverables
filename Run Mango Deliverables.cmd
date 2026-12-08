@echo off
title Mango Deliverables
cd /d "%~dp0"
call pnpm tauri dev
pause
