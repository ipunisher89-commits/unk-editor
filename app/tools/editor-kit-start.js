#!/usr/bin/env node
"use strict";

/**
 * Передняя часть запуска UNK-редактора.
 *
 * Сама она работает доли секунды: проверяет сервер, при необходимости
 * поднимает скрытый фоновый хранитель и открывает редактор в браузере.
 * Закрытие этой программы или окна терминала редактор не останавливает.
 */

const path = require("node:path");
const { spawn } = require("node:child_process");
const { readToken } = require("./lib/bridge-client.js");

const PORT = Number(process.env.UNK_EDITOR_PORT) || 4318;
const BASE = "http://127.0.0.1:" + PORT;
const ROOT = path.resolve(__dirname, "..");
const HOST_SCRIPT = path.join(__dirname, "editor-host.js");

function openBrowser(url) {
  if (process.platform === "win32") {
    spawn("cmd.exe", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

function authUrl(base) {
  try {
    return base + "/auth?token=" + encodeURIComponent(readToken());
  } catch (err) {
    return base + "/";
  }
}

function launchHost() {
  try {
    const child = spawn(process.execPath, [HOST_SCRIPT], {
      cwd: ROOT,
      env: Object.assign({}, process.env, { UNK_EDITOR_PORT: String(PORT) }),
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    child.on("error", () => { /* ошибку покажет проверка /health */ });
    child.unref();
  } catch (err) {
    /* ниже проверим, поднялся ли сервер */
  }
}

async function health() {
  try {
    const res = await fetch(BASE + "/health", { cache: "no-store", signal: AbortSignal.timeout(900) });
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.ok ? data : null;
  } catch (err) {
    return null;
  }
}

async function waitForHealth(timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const status = await health();
    if (status) return status;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return null;
}

async function main() {
  const noOpen = process.argv.includes("--no-open") || process.env.UNK_EDITOR_NO_OPEN === "1";
  const alreadyRunning = await health();
  // Всегда проверяем наличие хранителя: даже если сервер сейчас жив,
  // после закрытия старого окна он должен остаться под присмотром.
  launchHost();
  const status = alreadyRunning || await waitForHealth(20000);
  if (!status) {
    console.error("Не удалось запустить редактор UNK. Перезапустите его ещё раз.");
    console.error("Если ошибка повторяется, проверьте, что папка app не повреждена.");
    process.exitCode = 1;
    return;
  }
  if (noOpen) {
    console.log("Редактор UNK работает в фоне.");
    return;
  }
  openBrowser(authUrl(BASE));
  console.log("Редактор UNK открыт в браузере.");
}

main().catch((err) => {
  console.error("Не удалось запустить редактор:", err && err.message || err);
  process.exit(1);
});
