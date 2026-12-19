@echo off
setlocal
where.exe node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS from https://nodejs.org/en/download then try again.
  pause
  exit /b 1
)
node "%~dp0server.mjs"
if errorlevel 1 pause
