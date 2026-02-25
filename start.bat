@echo off
title Grok Studio Desktop - Launcher
color 0A

echo.
echo  ============================================
echo    Grok Studio Desktop - Starting...
echo  ============================================
echo.

cd /d "%~dp0"

:: Step 1: Check Node.js
where node >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Node.js not found. Install from https://nodejs.org
    pause
    exit /b 1
)

:: Step 2: Install dependencies if needed
if not exist "node_modules" (
    echo [1/5] Installing dependencies...
    call npm install
    echo.
) else (
    echo [1/5] Dependencies OK
)

:: Step 3: Generate Prisma client if needed
if not exist "node_modules\.prisma\client" (
    echo [2/5] Generating Prisma client...
    call npm run prisma:generate
    echo.
) else (
    echo [2/5] Prisma client OK
)

:: Step 4: Push database schema
echo [3/5] Initializing database...
call npm run prisma:push 2>nul
echo.

:: Step 5: Build TypeScript
echo [4/5] Building TypeScript...
call npm run build:electron
call npm run build:backend
echo.

:: Step 6: Launch
echo [5/5] Launching Grok Studio...
echo.
echo  Starting MockProvider on :3098...
echo  Starting Vite dev server + Electron...
echo.
echo  Press Ctrl+C to stop all processes.
echo  ============================================
echo.

:: Start MockProvider in background, then electron:dev
start "MockProvider" /min cmd /c "npx ts-node apps/desktop/backend/mockProvider.ts"
timeout /t 2 /nobreak >nul

:: Start Vite + Electron
call npx concurrently "npm run dev" "npx wait-on http://localhost:5173 && npx electron ."
