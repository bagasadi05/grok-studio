@echo off
title Grok Studio - Stop All
echo Stopping all Grok Studio processes...
taskkill /F /IM electron.exe 2>nul
taskkill /F /FI "WINDOWTITLE eq MockProvider" 2>nul
:: Kill node processes on our ports
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173" 2^>nul') do taskkill /F /PID %%a 2>nul
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3098" 2^>nul') do taskkill /F /PID %%a 2>nul
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":3099" 2^>nul') do taskkill /F /PID %%a 2>nul
echo Done. All processes stopped.
pause
