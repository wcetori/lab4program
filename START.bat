@echo off
setlocal
cd /d "%~dp0"
title TechMove - Lab 4
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js LTS from https://nodejs.org/ first.
  pause
  exit /b 1
)
echo Starting TechMove. Keep this window open.
echo Press Ctrl+C to stop the server.
node.exe "%~dp0lab4.cjs" --open
pause
