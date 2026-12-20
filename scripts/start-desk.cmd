@echo off
setlocal
cd /d "%~dp0\.."
if not exist "%USERPROFILE%\ulanzi-desk-logs" mkdir "%USERPROFILE%\ulanzi-desk-logs"
start "ulanzi-desk" /min cmd /c "yarn start >> \"%USERPROFILE%\ulanzi-desk-logs\ulanzi-desk.log\" 2>&1"
