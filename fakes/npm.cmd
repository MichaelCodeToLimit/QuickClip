@echo off
node "%~dp0fake-clip.mjs" npm %*
exit /b %ERRORLEVEL%
