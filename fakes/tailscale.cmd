@echo off
node "%~dp0fake-clip.mjs" tailscale %*
exit /b %ERRORLEVEL%
