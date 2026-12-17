@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo FakeScene requires Node.js 22.12 or newer. Please install Node.js and try again.
  pause
  exit /b 1
)
node.exe "%~dp0scripts\start.mjs" %*
if errorlevel 1 (
  echo FakeScene failed to start. See the error above.
  pause
  exit /b 1
)
