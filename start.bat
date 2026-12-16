@echo off
title Resign Countdown 20 Days
cd /d "%~dp0game"

where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo [ERROR] Node.js not found. Please install the LTS version from https://nodejs.org and run this again.
  echo.
  pause
  exit /b 1
)

node scripts\start.mjs
if errorlevel 1 pause
