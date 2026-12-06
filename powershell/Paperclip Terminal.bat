@echo off
cd /d "%~dp0"
attrib +h "%~dp0files" >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\clip-terminal.ps1" %*
echo.
pause
