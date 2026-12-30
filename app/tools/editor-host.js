#!/usr/bin/env node
"use strict";

/**
 * Фоновый хранитель офлайн-редактора.
 *
 * Запускается скрыто и не зависит от окна терминала. Держит мост живым:
 * если процесс моста завершился или перестал отвечать, поднимает его снова.
 * Когда редактором долго никто не пользуется, хранитель останавливает мост
 * и завершается сам.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { tokenFilePath } = require("./lib/bridge-client.js");

const PORT = Number(process.env.UNK_EDITOR_PORT) || 4318;
const BASE = "http://127.0.0.1:" + PORT;
const ROOT = path.resolve(__dirname, "..");
const BRIDGE = path.join(__dirname, "editor-bridge.js");
const HOST_DIR = path.join(os.tmpdir(), "unk-editor");
const LOCK_FILE = path.join(HOST_DIR, "host-" + PORT + ".lock");
const LOG_FILE = path.join(HOST_DIR, "host-" + PORT + ".log");
const POLL_MS = 1500;
const UNHEALTHY_LIMIT = 10;
const IDLE_MS = Math.max(5000, Number(process.env.UNK_EDITOR_HOST_IDLE_MS) || 20 * 60 * 1000);
const LOG_LIMIT = 512 * 1024;

let child = null;
let shuttingDown = false;
let restartTimer = null;
let pollTimer = null;
let checking = false;
let unhealthyChecks = 0;
let zeroEditorsSince = Date.now();

function log(message) {
  try {
    fs.mkdirSync(HOST_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, new Date().toISOString() + " [" + PORT + "] " + message + "\n", "utf8");
  } catch (err) {
    /* журнал не должен ломать запуск редактора */
  }
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err && err.code === "EPERM";
  }
}

function acquireLock() {
  try {
    fs.mkdirSync(HOST_DIR, { recursive: true });
  } catch (err) {
    return false;
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = fs.openSync(LOCK_FILE, "wx");
      fs.writeSync(fd, String(process.pid));
      fs.closeSync(fd);
      return true;
    } catch (err) {
      if (!err || err.code !== "EEXIST") return false;
      let owner = 0;
      try { owner = Number(fs.readFileSync(LOCK_FILE, "utf8").trim()) || 0; } catch (readErr) { owner = 0; }
      if (owner !== process.pid && pidAlive(owner)) return false;
      try { fs.unlinkSync(LOCK_FILE); } catch (unlinkErr) { return false; }
    }
  }
  return false;
}

function releaseLock() {
  try {
    const owner = Number(fs.readFileSync(LOCK_FILE, "utf8").trim()) || 0;
    if (owner === process.pid) fs.unlinkSync(LOCK_FILE);
  } catch (err) {
    /* уже удалён */
  }
}

function prepareLog() {
  try {
    fs.mkdirSync(HOST_DIR, { recursive: true });
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > LOG_LIMIT) fs.writeFileSync(LOG_FILE, "", "utf8");
  } catch (err) {
    /* не критично */
  }
}

function openLogFd() {
  try { return fs.openSync(LOG_FILE, "a"); } catch (err) { return "ignore"; }
}

async function health() {
  try {
    const res = await fetch(BASE + "/health", { cache: "no-store", signal: AbortSignal.timeout(1200) });
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.ok ? data : null;
  } catch (err) {
    return null;
  }
}

function persistentToken() {
  const override = String(process.env.UNK_EDITOR_TOKEN || "").trim();
  if (override) return override;
  try {
    const token = fs.readFileSync(tokenFilePath(), "utf8").trim();
    if (token.length >= 32 && token.length <= 256) return token;
  } catch (err) {
    /* первый запуск: мост создаст новый токен */
  }
  return "";
}

function scheduleRestart(delay) {
  if (shuttingDown || restartTimer) return;
  restartTimer = setTimeout(() => {
    restartTimer = null;
    check();
  }, delay);
  if (typeof restartTimer.unref === "function") restartTimer.unref();
}

function startBridge() {
  if (shuttingDown || child) return;
  const env = Object.assign({}, process.env, {
    UNK_EDITOR_PORT: String(PORT),
    UNK_EDITOR_NO_OPEN: "1"
  });
  const token = persistentToken();
  if (token) env.UNK_EDITOR_TOKEN = token;
  const logFd = openLogFd();
  let proc;
  try {
    proc = spawn(process.execPath, [BRIDGE], {
      cwd: ROOT,
      env: env,
      stdio: ["ignore", logFd, logFd],
      windowsHide: true
    });
  } catch (err) {
    log("не удалось запустить мост: " + (err && err.message || err));
    scheduleRestart(1000);
    return;
  } finally {
    if (typeof logFd === "number") {
      try { fs.closeSync(logFd); } catch (err) { /* ignore */ }
    }
  }
  child = proc;
  log("мост запущен, pid=" + proc.pid);
  proc.on("error", (err) => {
    log("ошибка процесса моста: " + (err && err.message || err));
    if (child === proc) child = null;
    scheduleRestart(1000);
  });
  proc.on("exit", (code, signal) => {
    log("мост завершился, code=" + code + (signal ? ", signal=" + signal : ""));
    if (child === proc) child = null;
    scheduleRestart(350);
  });
}

async function check() {
  if (shuttingDown || checking) return;
  checking = true;
  try {
    const status = await health();
    if (status) {
      unhealthyChecks = 0;
      if (Number(status.editors) > 0) zeroEditorsSince = 0;
      else if (!zeroEditorsSince) zeroEditorsSince = Date.now();
    } else {
      unhealthyChecks += 1;
      if (child && unhealthyChecks >= UNHEALTHY_LIMIT) {
        log("мост не отвечает, перезапускаю");
        try { child.kill(); } catch (err) { /* завершится сам */ }
      } else if (!child) {
        startBridge();
      }
    }
    // Отсчёт простоя начинается только после того, как мы реально увидели
    // отсутствие открытых вкладок. Сон ноутбука не должен выглядеть как
    // «редактором давно не пользуются».
    if (zeroEditorsSince && Date.now() - zeroEditorsSince > IDLE_MS) {
      log("редактором давно не пользуются — останавливаю фоновый мост");
      shutdown();
    }
  } finally {
    checking = false;
  }
}

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  if (pollTimer) clearInterval(pollTimer);
  if (restartTimer) clearTimeout(restartTimer);
  let finished = false;
  function finish() {
    if (finished) return;
    finished = true;
    releaseLock();
    process.exit(0);
  }
  if (!child) {
    finish();
    return;
  }
  const proc = child;
  proc.once("exit", finish);
  try { proc.kill(); } catch (err) { /* уже завершён */ }
  const forceTimer = setTimeout(finish, 1500);
  if (typeof forceTimer.unref === "function") forceTimer.unref();
}

async function main() {
  if (!acquireLock()) process.exit(0);
  process.on("exit", releaseLock);
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  prepareLog();
  log("хранитель запущен, pid=" + process.pid);
  if (!(await health())) startBridge();
  zeroEditorsSince = Date.now();
  pollTimer = setInterval(check, POLL_MS);
  check();
}

main().catch((err) => {
  log("фатальная ошибка: " + (err && err.stack || err));
  releaseLock();
  process.exit(1);
});
