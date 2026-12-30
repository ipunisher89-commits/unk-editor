#!/bin/bash
# UNK Editor для macOS: тихий запуск без Терминала и без окна,
# которое нужно держать открытым. Сервер работает в фоне под присмотром.
set -u

MACOS_DIR="$(cd "$(dirname "$0")" && pwd)"
KIT_ROOT="$(cd "$MACOS_DIR/../../.." && pwd)"
APP_DIR="$KIT_ROOT/app"
START_SCRIPT="$APP_DIR/tools/editor-kit-start.js"

show_error() {
  /usr/bin/osascript -e 'display alert "UNK Editor" message "Не удалось запустить редактор. Попробуйте открыть START-EDITOR.app ещё раз. Если не поможет, переустановите комплект целиком." as critical' >/dev/null 2>&1 || true
}

if [ ! -f "$START_SCRIPT" ]; then
  show_error
  exit 1
fi

# Снимаем карантин скачанного архива только с файлов этого комплекта.
if command -v xattr >/dev/null 2>&1; then
  xattr -dr com.apple.quarantine "$KIT_ROOT" >/dev/null 2>&1 || true
fi

ARCH="$(uname -m)"
case "$ARCH" in
  arm64)
    NODE="$APP_DIR/runtime/mac-arm64/node"
    ;;
  x86_64)
    NODE="$APP_DIR/runtime/mac-x64/node"
    ;;
  *)
    show_error
    exit 1
    ;;
esac

if [ ! -f "$NODE" ]; then
  show_error
  exit 1
fi

if [ ! -x "$NODE" ]; then
  chmod +x "$NODE" >/dev/null 2>&1 || true
fi
if [ ! -x "$NODE" ]; then
  show_error
  exit 1
fi

LOG_DIR="$HOME/Library/Logs/UNK-Editor"
mkdir -p "$LOG_DIR" >/dev/null 2>&1 || true
"$NODE" "$START_SCRIPT" >"$LOG_DIR/launcher.log" 2>&1
STATUS=$?
if [ "$STATUS" -ne 0 ]; then
  show_error
fi
exit "$STATUS"
