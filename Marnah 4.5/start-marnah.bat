@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul
cd /d "%~dp0"

set "APP_PORT=4173"
if exist ".env" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    if /i "%%A"=="PORT" if not "%%B"=="" set "APP_PORT=%%B"
  )
)

set "NODE_BIN="
where node >nul 2>nul
if not errorlevel 1 set "NODE_BIN=node"

if not defined NODE_BIN (
  set "PORTABLE=%LOCALAPPDATA%\MarnahRuntime\node-v26.15.0-win-x64\node.exe"
  if exist "!PORTABLE!" set "NODE_BIN=!PORTABLE!"
)
if not defined NODE_BIN (
  if exist "%~dp0runtime\node.exe" set "NODE_BIN=%~dp0runtime\node.exe"
)

if not defined NODE_BIN (
  echo.
  echo   Node.js 18 or newer was not found.
  echo   Install it from https://nodejs.org and run this file again.
  echo.
  pause
  exit /b 1
)

if not exist ".env" copy ".env.example" ".env" >nul

echo.
echo   Starting Marnah Cinema on http://127.0.0.1:%APP_PORT%
echo   Close the minimized server window to stop it.
echo.

start "Marnah Cinema Server" /min cmd /k ""!NODE_BIN!" server.js"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:%APP_PORT%"
endlocal
