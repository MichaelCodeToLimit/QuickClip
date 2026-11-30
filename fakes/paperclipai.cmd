@echo off
node "%~dp0fake-clip.mjs" paperclipai %*
exit /b %ERRORLEVEL%
