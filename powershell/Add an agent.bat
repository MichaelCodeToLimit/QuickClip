@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\clip-add-agent.ps1" %*
echo.
pause
