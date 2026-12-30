@echo off
chcp 65001 >nul
title UNK - редактор
cd /d "%~dp0"
set "UNK_NODE="
if exist "runtime\node.exe" set "UNK_NODE=runtime\node.exe"
if not defined UNK_NODE (
  where node >nul 2>nul
  if not errorlevel 1 set "UNK_NODE=node"
)
if not defined UNK_NODE (
  echo [Ошибка] Это лёгкий комплект, а Node.js в системе не найден.
  echo Установите Node.js 22+ с https://nodejs.org/ и откройте START-EDITOR.cmd снова.
  echo Либо скачайте полный комплект со встроенным Node.js на сайте UNK.
  echo.
  pause
  exit /b 1
)
"%UNK_NODE%" "tools\editor-kit-start.js"
if errorlevel 1 (
  echo.
  echo Не удалось запустить редактор. Проверьте сообщение выше.
  echo.
  pause
  exit /b 1
)
exit /b 0
