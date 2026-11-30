@echo off
node "%~dp0fake-clip.mjs" claude %*
exit /b %ERRORLEVEL%
