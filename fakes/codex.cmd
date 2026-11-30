@echo off
node "%~dp0fake-clip.mjs" codex %*
exit /b %ERRORLEVEL%
