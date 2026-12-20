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

echo [1/3] Installing project dependencies...
call npm install
if errorlevel 1 (
  echo [ERROR] npm install failed. Check your internet connection.
  pause
  exit /b 1
)

echo.
echo [2/3] Ensuring Electron and electron-builder are installed...
if not exist "node_modules\electron" (
  call npm install -D electron electron-builder
  if errorlevel 1 (
    echo [ERROR] Failed to install electron / electron-builder.
    pause
    exit /b 1
  )
)

echo.
echo [3/3] Building VSmart AI Windows Installer (.exe)...
call npm run dist:win
if errorlevel 1 (
  echo [ERROR] Windows build failed. Review the error above.
  pause
  exit /b 1
)

echo.
echo ========================================================
echo   SUCCESS! Installer is ready inside the release folder:
echo   release\VSmart-AI-Setup-1.0.0.exe
echo ========================================================
echo.

if exist "release" (
  explorer "release"
)
pause
