@echo off
cd /d "%~dp0"
if not exist "runtime\node.exe" (
  echo This build needs the bundled runtime\node.exe from the full kit.
  pause
  exit /b 1
)
"runtime\node.exe" "tools\build-editor.js"
if errorlevel 1 pause
