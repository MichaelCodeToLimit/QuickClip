@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\clip-uninstall.ps1" %*
echo.
pause
