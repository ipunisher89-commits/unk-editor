"use strict";

/**
 * Общий клиент локального моста UNK для CLI, MCP и моста.
 * Только Node.js (CommonJS). Здесь собраны:
 *   - единая таблица MIME-типов (включая .svg);
 *   - путь к пользовательскому файлу токена и его чтение;
 *   - HTTP-запросы с Authorization: Bearer и X-Editor-Id;
 *   - staging файла, удаление staging и экспорт проекта.
 *
 * Токен никогда не печатается и не передаётся в URL API.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");

const FILE_LIMIT = 1536 * 1024 * 1024;
const MIME_BY_EXT = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".gif": "image/gif", ".avif": "image/avif",
  ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".ogg": "audio/ogg", ".wav": "audio/wav",
  ".flac": "audio/flac", ".opus": "audio/opus", ".mp4": "video/mp4", ".webm": "video/webm",
  ".pdf": "application/pdf", ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain", ".rtf": "application/rtf", ".odt": "application/vnd.oasis.opendocument.text",
  ".ods": "application/vnd.oasis.opendocument.spreadsheet", ".odp": "application/vnd.oasis.opendocument.presentation",
  ".csv": "text/csv", ".md": "text/markdown", ".zip": "application/zip", ".unk": "application/zip"
};

function mimeForName(name) {
  return MIME_BY_EXT[path.extname(String(name || "")).toLowerCase()] || "application/octet-stream";
}

function bridgeUrl() {
  return String(process.env.UNK_EDITOR_BRIDGE_URL || "http://127.0.0.1:4318").replace(/\/+$/, "");
}

function tokenFilePath() {
  if (process.env.UNK_EDITOR_TOKEN_FILE) return path.resolve(process.env.UNK_EDITOR_TOKEN_FILE);
  if (process.platform === "win32") {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "UNK", "editor-bridge", "token");
  }
  const runtime = process.env.XDG_RUNTIME_DIR;
  if (runtime) return path.join(runtime, "unk-editor", "bridge-token");
  return path.join(os.homedir(), ".local", "state", "unk-editor", "bridge-token");
}

function writeTokenFile(token, file) {
  const target = file || tokenFilePath();
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(dir, 0o700); } catch (err) { /* Windows ACL, не POSIX-режим */ }
  const tmp = target + "." + process.pid + "." + crypto.randomBytes(6).toString("hex") + ".tmp";
  fs.writeFileSync(tmp, String(token) + "\n", { encoding: "utf8", mode: 0o600, flag: "wx" });
  try { fs.chmodSync(tmp, 0o600); } catch (err) { /* Windows ACL */ }
  try {
    fs.renameSync(tmp, target);
  } catch (err) {
    try { fs.writeFileSync(target, String(token) + "\n", { encoding: "utf8", mode: 0o600 }); }
    finally { try { fs.unlinkSync(tmp); } catch (cleanupErr) { /* ignore */ } }
  }
  try { fs.chmodSync(target, 0o600); } catch (err) { /* Windows ACL */ }
  return target;
}

function readToken() {
  const env = String(process.env.UNK_EDITOR_TOKEN || "").trim();
  if (env) return env;
  const file = tokenFilePath();
  let token = "";
  try {
    token = fs.readFileSync(file, "utf8").trim();
  } catch (err) {
    throw new Error("Не найден токен локального моста (" + file + "). Запустите редактор через START-EDITOR и обновите вкладку.");
  }
  if (!token) throw new Error("Файл токена локального моста пуст: " + file);
  return token;
}

function editorIdFromEnv() {
  return String(process.env.UNK_EDITOR_ID || "").trim();
}

async function request(pathname, options) {
  const opts = options || {};
  const token = readToken();
  const headers = Object.assign({ Accept: "application/json" }, opts.headers || {});
  headers.Authorization = "Bearer " + token;
  const editorId = String(opts.editorId || "").trim();
  if (editorId) headers["X-Editor-Id"] = editorId;
  let res;
  try {
    res = await fetch(bridgeUrl() + pathname, {
      method: opts.method || "GET",
      headers,
      body: opts.body,
      signal: opts.signal || AbortSignal.timeout(opts.timeoutMs || 35000)
    });
  } catch (err) {
    throw new Error("Локальный мост недоступен (" + bridgeUrl() + "). Запустите редактор через START-EDITOR. Причина: " + (err && err.message || err));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    let message = data.error || ("Мост вернул HTTP " + res.status);
    if (Array.isArray(data.editors) && data.editors.length) {
      message += "\nОткрытые вкладки редактора:\n" + data.editors.map((item) =>
        "  " + item.editorId + (item.title ? " — " + item.title : "") + (item.rev != null ? " (rev " + item.rev + ")" : "")
      ).join("\n");
    }
    if (data.code === "editorAmbiguous") {
      const first = data.editors && data.editors[0] && data.editors[0].editorId;
      message += "\nУкажите вкладку: --editor " + (first || "<editorId>") +
        " (CLI), переменная UNK_EDITOR_ID или аргумент editorId в MCP.";
    }
    const err = new Error(message);
    err.status = res.status;
    err.code = data.code || String(res.status);
    err.editors = Array.isArray(data.editors) ? data.editors : null;
    throw err;
  }
  return data;
}

async function callOperation(op, args, options) {
  const opts = options || {};
  const client = opts.client || "UNK CLI-агент";
  const editorId = String(opts.editorId || editorIdFromEnv()).trim();
  const data = await request("/api/agent/execute", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Agent-Name": encodeURIComponent(client)
    },
    body: JSON.stringify({ op, args: args || {}, client, editorId: editorId || undefined }),
    editorId
  });
  return data.result;
}

async function status() {
  return request("/api/agent/status");
}

async function stageLocalFile(input) {
  if (!input) throw new Error("Нужен путь к файлу path.");
  const absolute = path.resolve(String(input));
  let stat;
  try { stat = fs.statSync(absolute); } catch (err) { throw new Error("Файл не найден: " + absolute); }
  if (!stat.isFile()) throw new Error("Это не файл: " + absolute);
  if (!stat.size) throw new Error("Файл пустой: " + absolute);
  if (stat.size > FILE_LIMIT) throw new Error("Файл больше 1,5 ГБ: " + absolute);
  const mime = mimeForName(absolute);
  const data = await request("/api/agent/stage", {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-File-Name": encodeURIComponent(path.basename(absolute)),
      "X-File-Mime": mime
    },
    body: fs.readFileSync(absolute),
    timeoutMs: 180000
  });
  return { id: data.id, name: data.name || path.basename(absolute), mime: data.mime || mime, size: data.size, path: absolute };
}

async function discardStage(id) {
  if (!id) return;
  try {
    await request("/api/agent/stage?id=" + encodeURIComponent(id), { method: "DELETE" });
  } catch (err) {
    /* очистка не должна скрывать исходную ошибку */
  }
}

async function projectExport(args, options) {
  const opts = options || {};
  const input = args || {};
  const format = input.format === "legacy" ? "legacy" : "unk";
  const info = await callOperation("project.export", { id: input.id, format }, {
    editorId: opts.editorId,
    client: opts.client || "UNK CLI-агент"
  });
  const bytes = Buffer.from(String(info.dataBase64 || ""), "base64");
  let target;
  if (input.path == null || input.path === "") {
    target = path.resolve(info.fileName);
  } else {
    const raw = String(input.path);
    target = path.resolve(raw);
    let isDir = false;
    try { isDir = fs.statSync(target).isDirectory(); } catch (err) { /* файла ещё нет */ }
    if (isDir || /[\\/]$/.test(raw)) {
      fs.mkdirSync(target, { recursive: true });
      target = path.join(target, info.fileName);
    }
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, bytes);
  const result = Object.assign({}, info, { format, path: target, size: bytes.length, written: true });
  delete result.dataBase64;
  return result;
}

module.exports = {
  FILE_LIMIT,
  MIME_BY_EXT,
  mimeForName,
  bridgeUrl,
  tokenFilePath,
  writeTokenFile,
  readToken,
  editorIdFromEnv,
  request,
  callOperation,
  status,
  stageLocalFile,
  discardStage,
  projectExport
};
