@echo off
node "%~dp0fake-clip.mjs" gemini %*
exit /b %ERRORLEVEL%
