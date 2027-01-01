@echo off
setlocal enabledelayedexpansion
title VSmart AI - Windows Installer Builder

echo ========================================================
echo   VSmart AI Desktop - One-Click Windows .EXE Builder
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this PC.
  echo Please download and install Node.js LTS from https://nodejs.org/
  echo Then run this file again.
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy ".env.example" ".env" >nul
    echo [INFO] Created .env from .env.example.
    echo        Add your GEMINI_API_KEY in .env later if needed.
    echo.
  )
)

echo [1/2] Installing project dependencies (npm ci)...
if exist "package-lock.json" (
  call npm ci
) else (
  call npm install
)
if errorlevel 1 (
  echo [ERROR] Dependency installation failed. Check your internet connection.
  pause
  exit /b 1
)

echo.
echo [2/2] Building VSmart AI Windows Installer (.exe)...
call npm run dist:win
if errorlevel 1 (
  echo [ERROR] Windows build failed. Review the error above.
  pause
  exit /b 1
)

for /f "usebackq delims=" %%v in (`node -p "require('./package.json').version"`) do set "APP_VERSION=%%v"
if not defined APP_VERSION set "APP_VERSION=1.0.2"

echo.
echo ========================================================
echo   SUCCESS! Installer is ready inside the release folder:
echo   release\VSmart-AI-Setup-%APP_VERSION%.exe
echo ========================================================
echo.

if exist "release" (
  explorer "release"
)
pause
