#!/bin/bash
# UNK editor 1.4.0 — запасной запуск на macOS через Терминал.
# Основной запуск — START-EDITOR.app. Это окно можно закрыть сразу после
# открытия редактора в браузере: сервер продолжает работать в фоне.
set -u

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
KIT_ROOT="$(cd "$APP_DIR/.." && pwd)"

printf '\033]0;UNK - редактор\007'

if command -v xattr >/dev/null 2>&1; then
  xattr -dr com.apple.quarantine "$KIT_ROOT" >/dev/null 2>&1 || true
fi

pause_exit() {
  local code="$1"
  echo ""
  read -r -n 1 -s -p "Нажмите любую клавишу, чтобы закрыть окно..." || true
  echo ""
  exit "$code"
}

ARCH="$(uname -m)"
case "$ARCH" in
  arm64)
    NODE="$APP_DIR/runtime/mac-arm64/node"
    ;;
  x86_64)
    NODE="$APP_DIR/runtime/mac-x64/node"
    ;;
  *)
    echo "Неподдерживаемая архитектура Mac: $ARCH."
    echo "Нужен Apple Silicon (arm64) или Intel (x86_64)."
    pause_exit 1
    ;;
esac

if [ ! -f "$NODE" ]; then
  echo "Не найден встроенный Node.js: $NODE"
  echo "Распакуйте весь архив UNK-editor целиком, сохранив папку app рядом с START-EDITOR.app."
  pause_exit 1
fi

chmod +x "$NODE" "$APP_DIR/launchers/mac/START-EDITOR.command" >/dev/null 2>&1 || true
if [ ! -x "$NODE" ]; then
  echo "Нет права на запуск встроенного Node.js: $NODE"
  echo "Выполните в Терминале:"
  echo "  chmod +x \"$NODE\""
  pause_exit 1
fi

echo "Запускаю редактор UNK ($ARCH)…"
"$NODE" "$APP_DIR/tools/editor-kit-start.js"
STATUS=$?
echo ""
if [ "$STATUS" -eq 0 ]; then
  echo "Готово. Редактор открыт в браузере и работает в фоне."
  echo "Это окно можно закрыть."
  exit 0
fi
echo "Не удалось запустить редактор. Проверьте сообщение выше."
pause_exit "$STATUS"
