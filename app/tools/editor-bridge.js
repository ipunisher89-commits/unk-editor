#!/usr/bin/env node
"use strict";

/**
 * Локальный мост для офлайн-редактора UNK.
 *
 * Отдаёт офлайн-редактор на 127.0.0.1, подключает к нему WebSocket
 * и принимает команды агента через POST /api/agent/execute.
 * Наружу ничего не публикуется. Запуск:
 *
 *   node tools/editor-bridge.js
 *   node tools/editor-bridge.js --no-open --port=4318
 */

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const { MIME_BY_EXT, writeTokenFile, tokenFilePath } = require("./lib/bridge-client.js");
const { editorDataDir, editorStageDir, migrateLegacyStore } = require("./lib/editor-store.js");

const ROOT = path.resolve(__dirname, "..");
const DEFAULT_PORT = Number(process.env.UNK_EDITOR_PORT) || 4318;
const args = process.argv.slice(2);
const noOpen = args.includes("--no-open") || process.env.UNK_EDITOR_NO_OPEN === "1";
const portArg = args.find((a) => a.startsWith("--port="));
const PORT = portArg ? Number(portArg.slice("--port=".length)) : DEFAULT_PORT;
const HOST = "127.0.0.1";
const EDITOR_FILE = path.join(ROOT, "site", "offline", "unk-editor-1.0.html");
const EXPLICIT_OFFLINE_DIR = process.env.UNK_EDITOR_OFFLINE_DIR
  ? path.resolve(process.env.UNK_EDITOR_OFFLINE_DIR)
  : "";
const OFFLINE_DIR = EXPLICIT_OFFLINE_DIR || editorDataDir();
if (!EXPLICIT_OFFLINE_DIR) {
  const migration = migrateLegacyStore(path.join(ROOT, "data", "editor-offline"), OFFLINE_DIR);
  if (migration.migrated) {
    console.log("Проекты перенесены в папку пользователя: " + OFFLINE_DIR);
    if (migration.warning) console.error("Старую папку с данными не удалось удалить: " + migration.warning);
  } else if (migration.reason === "error") {
    console.error("Не удалось перенести старые проекты в папку пользователя: " + migration.error);
  }
}
const OFFLINE_FILE = path.join(OFFLINE_DIR, "projects.json");
const OFFLINE_FILES_DIR = path.join(OFFLINE_DIR, "files");
const STAGE_DIR = process.env.UNK_EDITOR_STAGE_DIR
  ? path.resolve(process.env.UNK_EDITOR_STAGE_DIR)
  : editorStageDir(PORT);
const STAGE_LIMIT = 1536 * 1024 * 1024;

const STAGE_MAX_AGE_MS = 60 * 60 * 1000;
function stageCleanup(options) {
  const all = Boolean(options && options.all);
  const cutoff = Date.now() - (Number(options && options.maxAgeMs) || STAGE_MAX_AGE_MS);
  let names;
  try { names = fs.readdirSync(STAGE_DIR); } catch (err) { return; }
  for (const name of names) {
    if (!/\.(bin|json|part)$/.test(name)) continue;
    const full = path.join(STAGE_DIR, name);
    try {
      const stat = fs.statSync(full);
      if (stat.isFile() && (all || stat.mtimeMs < cutoff)) fs.unlinkSync(full);
    } catch (err) { /* файл уже удалён */ }
  }
}

function stagePaths(id) {
  return { blob: path.join(STAGE_DIR, id + ".bin"), meta: path.join(STAGE_DIR, id + ".json") };
}

function stageReadMeta(id) {
  if (!/^[a-f0-9]{16,64}$/.test(String(id || ""))) return null;
  try {
    const meta = JSON.parse(fs.readFileSync(stagePaths(id).meta, "utf8"));
    return meta && typeof meta === "object" ? meta : null;
  } catch (err) {
    return null;
  }
}

const OFFLINE_BACKUP = OFFLINE_FILE + ".bak";

function offlineReadJson(file) {
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (parsed && typeof parsed === "object" && parsed.projects && typeof parsed.projects === "object") return parsed;
  } catch (err) { /* файла нет или он повреждён */ }
  return null;
}

function offlineLoad() {
  const primary = offlineReadJson(OFFLINE_FILE);
  if (primary) return primary;
  const backup = offlineReadJson(OFFLINE_BACKUP);
  if (backup) {
    console.error("projects.json не прочитан; загружена резервная копия " + OFFLINE_BACKUP);
    return backup;
  }
  return { version: 1, projects: {} };
}

function offlineCleanupTemps() {
  const prefix = path.basename(OFFLINE_FILE) + ".";
  try {
    for (const name of fs.readdirSync(OFFLINE_DIR)) {
      if ((!name.startsWith(prefix) || !name.endsWith(".tmp")) &&
        name !== path.basename(OFFLINE_BACKUP) + ".tmp") continue;
      try { fs.unlinkSync(path.join(OFFLINE_DIR, name)); } catch (err) { /* ignore */ }
    }
  } catch (err) { /* каталога ещё нет */ }
}

function offlineFilesCleanup() {
  let names;
  try { names = fs.readdirSync(OFFLINE_FILES_DIR); } catch (err) { return; }
  const existing = new Set(names);
  for (const name of names) {
    if (name.endsWith(".part")) {
      try { fs.unlinkSync(path.join(OFFLINE_FILES_DIR, name)); } catch (err) { /* ignore */ }
      continue;
    }
    if (name.endsWith(".bin") && !existing.has(name.slice(0, -4) + ".json")) {
      try { fs.unlinkSync(path.join(OFFLINE_FILES_DIR, name)); } catch (err) { /* ignore */ }
    }
  }
}

const offlineState = offlineLoad();
offlineCleanupTemps();
offlineFilesCleanup();

let offlineWriteChain = Promise.resolve();
let offlineMutationChain = Promise.resolve();

async function offlineWriteSnapshot(body) {
  await fs.promises.mkdir(OFFLINE_DIR, { recursive: true });
  const tmp = OFFLINE_FILE + "." + crypto.randomBytes(6).toString("hex") + ".tmp";
  let handle = null;
  try {
    handle = await fs.promises.open(tmp, "wx", 0o600);
    await handle.writeFile(body, "utf8");
    try { await handle.sync(); } catch (err) { /* некоторые ФС не поддерживают fsync */ }
    await handle.close();
    handle = null;
    // Предыдущая версия сохраняется отдельно и тоже атомарно.
    try {
      await fs.promises.copyFile(OFFLINE_FILE, OFFLINE_BACKUP + ".tmp");
      await fs.promises.rename(OFFLINE_BACKUP + ".tmp", OFFLINE_BACKUP);
    } catch (err) {
      if (err.code !== "ENOENT") console.error("Не удалось обновить резервную копию проектов: " + (err.message || err));
      try { await fs.promises.unlink(OFFLINE_BACKUP + ".tmp"); } catch (cleanupErr) { /* ignore */ }
    }
    await fs.promises.rename(tmp, OFFLINE_FILE);
  } catch (err) {
    if (handle) { try { await handle.close(); } catch (closeErr) { /* ignore */ } }
    try { await fs.promises.unlink(tmp); } catch (cleanupErr) { /* ignore */ }
    throw err;
  }
}

function offlinePersist() {
  const body = JSON.stringify(offlineState);
  const run = offlineWriteChain.then(() => offlineWriteSnapshot(body));
  offlineWriteChain = run.catch(() => {});
  return run;
}

function withOfflineMutation(task) {
  const run = offlineMutationChain.then(task, task);
  offlineMutationChain = run.catch(() => {});
  return run;
}

function bridgeHttpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function offlineId(value) {
  return /^[A-Za-z0-9_-]{6,80}$/.test(String(value || ""));
}

function offlineSummary(p) {
  return {
    id: p.id,
    title: p.title || "",
    template: p.template || "blank",
    originLang: p.originLang || "ru",
    rev: Number(p.rev) || 0,
    createdAt: p.createdAt || null,
    updatedAt: p.updatedAt || null
  };
}

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error("Неверный порт.");
  process.exit(1);
}

const ALLOWED_ORIGINS = new Set([
  "http://127.0.0.1:" + PORT,
  "http://localhost:" + PORT
]);
const COOKIE_NAME = "unk_editor_session";

const TOKEN = (() => {
  const override = String(process.env.UNK_EDITOR_TOKEN || "").trim();
  if (override) {
    if (override.length < 16) {
      console.error("UNK_EDITOR_TOKEN слишком короткий: минимум 16 символов.");
      process.exit(1);
    }
    return override;
  }
  return crypto.randomBytes(32).toString("base64url");
})();

const editorConnections = new Set();
let seq = 0;
const pending = new Map();

function tokenEquals(candidate) {
  if (typeof candidate !== "string" || !candidate) return false;
  const got = crypto.createHash("sha256").update(candidate).digest();
  const want = crypto.createHash("sha256").update(TOKEN).digest();
  return crypto.timingSafeEqual(got, want);
}

function finalizeConnection(conn) {
  conn.open = false;
  editorConnections.delete(conn);
  for (const [id, job] of pending) {
    if (job.conn === conn) {
      clearTimeout(job.timer);
      pending.delete(id);
      job.reject(new Error("Редактор закрыт до выполнения команды."));
    }
  }
}

function openEditors() {
  const list = [];
  for (const conn of [...editorConnections]) {
    const socket = conn.socket;
    if (!conn.open || !socket || socket.destroyed || socket.writableEnded) {
      finalizeConnection(conn);
      continue;
    }
    if (!conn.ready) continue;
    list.push(conn);
  }
  return list;
}

function editorInfo(conn) {
  return {
    editorId: conn.editorId,
    connectedAt: conn.connectedAt,
    lastSeenAt: conn.lastSeenAt || conn.connectedAt,
    title: conn.title || null,
    projectId: conn.projectId || null,
    rev: conn.rev != null ? conn.rev : null,
    projectMode: conn.projectMode || null,
    mode: conn.mode || null
  };
}

function updateConnMeta(conn, patch) {
  if (!conn || !patch || typeof patch !== "object") return;
  if (typeof patch.mode === "string") conn.mode = patch.mode.slice(0, 32);
  if (typeof patch.projectMode === "string") conn.projectMode = patch.projectMode.slice(0, 16);
  if (typeof patch.title === "string") conn.title = patch.title.slice(0, 200);
  if (typeof patch.projectId === "string") conn.projectId = patch.projectId.slice(0, 80);
  if (patch.rev != null && Number.isFinite(Number(patch.rev))) conn.rev = Number(patch.rev);
  conn.lastSeenAt = Date.now();
}

function updateConnMetaFromResult(conn, op, result) {
  if (!conn || !result || typeof result !== "object") return;
  if (result.project && typeof result.project === "object") {
    updateConnMeta(conn, {
      title: typeof result.project.title === "string" ? result.project.title : "",
      projectId: result.project.id != null ? String(result.project.id) : "",
      rev: result.project.rev
    });
  }
  if (op === "state") {
    updateConnMeta(conn, {
      mode: result.mode,
      projectMode: result.projectMode,
      title: result.project ? result.project.title : "",
      projectId: result.project ? result.project.id : "",
      rev: result.project ? result.project.rev : null
    });
  }
}

function pickEditor(requested) {
  const open = openEditors();
  const explicit = String(requested || process.env.UNK_EDITOR_ID || "").trim();
  if (explicit) {
    const target = open.find((conn) => conn.editorId === explicit);
    if (!target) {
      const err = bridgeHttpError(409,
        "Вкладка редактора " + explicit + " не подключена. Откройте нужную вкладку или выберите другую из списка.",
        "editorNotFound");
      err.editors = open.map(editorInfo);
      err.requestedEditorId = explicit;
      return { error: err };
    }
    return { target };
  }
  if (!open.length) {
    return { error: bridgeHttpError(503, "Окно редактора не открыто или мост ещё не подключён.", "editorUnavailable") };
  }
  if (open.length > 1) {
    const err = bridgeHttpError(409,
      "Открыто несколько вкладок редактора (" + open.length + "). Команда не отправлена, чтобы не изменить не ту вкладку. Укажите editorId явно.",
      "editorAmbiguous");
    err.editors = open.map(editorInfo);
    return { error: err };
  }
  return { target: open[0] };
}

function makeFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload || ""), "utf8");
  let header;
  if (data.length < 126) {
    header = Buffer.from([0x80 | opcode, data.length]);
  } else if (data.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(data.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(data.length), 2);
  }
  return Buffer.concat([header, data]);
}

function createSocket(socket, editorId) {
  const conn = {
    socket,
    editorId: editorId || ("ed_" + crypto.randomBytes(6).toString("hex")),
    connectedAt: Date.now(),
    lastSeenAt: Date.now(),
    title: null,
    projectId: null,
    rev: null,
    projectMode: null,
    mode: null,
    ready: false,
    buffer: Buffer.alloc(0),
    fragments: [],
    fragmentOpcode: 0,
    open: true,
    sendJson(value) {
      if (!this.open) return false;
      try {
        socket.write(makeFrame(0x1, JSON.stringify(value)));
        return true;
      } catch (err) {
        return false;
      }
    },
    close(code, reason) {
      if (!this.open) return;
      this.open = false;
      try {
        const payload = Buffer.alloc(2 + Buffer.byteLength(reason || ""));
        payload.writeUInt16BE(code || 1000, 0);
        payload.write(reason || "", 2);
        socket.write(makeFrame(0x8, payload));
      } catch (err) {
        /* ignore */
      }
      try { socket.end(); } catch (err) { /* ignore */ }
      finalizeConnection(conn);
    }
  };

  socket.on("data", (chunk) => {
    conn.buffer = Buffer.concat([conn.buffer, chunk]);
    try {
      drainFrames(conn);
    } catch (err) {
      conn.close(1002, "protocol error");
    }
  });
  socket.on("error", () => finalizeConnection(conn));
  socket.on("end", () => {
    finalizeConnection(conn);
    try { socket.end(); } catch (err) { /* ignore */ }
  });
  socket.on("close", () => finalizeConnection(conn));
  return conn;
}

function drainFrames(conn) {
  while (conn.buffer.length >= 2) {
    const b0 = conn.buffer[0], b1 = conn.buffer[1];
    const fin = (b0 & 0x80) !== 0;
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let offset = 2;
    if (len === 126) {
      if (conn.buffer.length < 4) return;
      len = conn.buffer.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      if (conn.buffer.length < 10) return;
      len = Number(conn.buffer.readBigUInt64BE(2));
      offset = 10;
    }
    const maskLen = masked ? 4 : 0;
    if (conn.buffer.length < offset + maskLen + len) return;
    const mask = masked ? conn.buffer.subarray(offset, offset + 4) : null;
    offset += maskLen;
    const payload = Buffer.from(conn.buffer.subarray(offset, offset + len));
    conn.buffer = conn.buffer.subarray(offset + len);
    if (masked) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];

    if (opcode === 0x8) {
      conn.close(1000, "");
      return;
    }
    if (opcode === 0x9) {
      conn.socket.write(makeFrame(0xA, payload));
      continue;
    }
    if (opcode === 0xA) continue;
    let complete = null;
    if (opcode === 0x1 || opcode === 0x2) {
      if (conn.fragmentOpcode) {
        conn.close(1002, "unexpected data frame");
        return;
      }
      if (fin) complete = payload;
      else {
        conn.fragmentOpcode = opcode;
        conn.fragments = [payload];
      }
    } else if (opcode === 0x0) {
      if (!conn.fragmentOpcode) {
        conn.close(1002, "unexpected continuation");
        return;
      }
      conn.fragments.push(payload);
      if (fin) {
        complete = Buffer.concat(conn.fragments);
        conn.fragments = [];
        conn.fragmentOpcode = 0;
      }
    } else {
      conn.close(1002, "unsupported opcode");
      return;
    }
    if (!complete) continue;
    let message;
    try { message = JSON.parse(complete.toString("utf8")); } catch (err) { continue; }
    if (!message || typeof message !== "object") continue;
    if (message.type === "hello") {
      if (Number(message.protocol) < 2) {
        conn.close(1008, "editor update required; reload the tab");
        continue;
      }
      conn.ready = true;
      updateConnMeta(conn, message);
      continue;
    }
    if (message.type === "result" && message.id != null) {
      const job = pending.get(message.id);
      if (!job) continue;
      pending.delete(message.id);
      clearTimeout(job.timer);
      if (message.ok) {
        const result = message.result === undefined ? null : message.result;
        updateConnMetaFromResult(conn, job.op, result);
        job.resolve(result);
      }
      else job.reject(new Error(message.error || "Ошибка операции."));
    }
  }
}

function sendOperation(op, opArgs, client, target) {
  return new Promise((resolve, reject) => {
    if (!target || !target.open) {
      reject(bridgeHttpError(503, "Окно редактора не открыто или мост ещё не подключён.", "editorUnavailable"));
      return;
    }
    const id = ++seq;
    const timer = setTimeout(() => {
      if (!pending.has(id)) return;
      pending.delete(id);
      reject(bridgeHttpError(504, "Редактор не ответил за 30 секунд.", "editorTimeout"));
    }, 30000);
    pending.set(id, { resolve, reject, timer, conn: target, op });
    const ok = target.sendJson({ type: "op", id, op, args: opArgs || {}, client: client || "внешний агент" });
    if (!ok) {
      clearTimeout(timer);
      pending.delete(id);
      reject(bridgeHttpError(503, "Не удалось отправить команду в редактор.", "editorUnavailable"));
    }
  });
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {});
      } catch (err) {
        reject(Object.assign(new Error("bad json"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error("payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function receiveToFile(req, target, limit) {
  return new Promise((resolve, reject) => {
    const expected = Number(req.headers["content-length"]);
    if (Number.isFinite(expected) && expected > limit) {
      reject(Object.assign(new Error("payload too large"), { status: 413 }));
      req.resume();
      return;
    }
    let out;
    try {
      out = fs.createWriteStream(target, { flags: "wx", mode: 0o600 });
    } catch (err) {
      reject(Object.assign(new Error("write failed"), { status: 500 }));
      return;
    }
    let size = 0;
    let settled = false;
    function fail(status) {
      if (settled) return;
      settled = true;
      req.unpipe(out);
      out.destroy();
      try { req.resume(); } catch (err) { /* ignore */ }
      fs.unlink(target, () => reject(Object.assign(new Error("upload failed"), { status })));
    }
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > limit) { fail(413); return; }
      if (!out.write(chunk)) {
        req.pause();
        out.once("drain", () => { if (!settled) req.resume(); });
      }
    });
    req.on("end", () => {
      if (settled) return;
      out.end(() => {
        if (settled) return;
        settled = true;
        resolve(size);
      });
    });
    req.on("aborted", () => fail(400));
    req.on("error", () => fail(400));
    out.on("error", () => fail(500));
  });
}

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

const TRANSLATE_LANGS = ["ru", "en", "de", "es", "pt", "fr", "ja", "zh", "ar", "tr"];

function secureCors(req, res, options) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (!ALLOWED_ORIGINS.has(origin)) return false;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers",
    "Authorization, Content-Type, X-Agent-Name, X-Editor-Id, X-File-Id, X-File-Name, X-File-Mime");
  if (options && options.expose) res.setHeader("Access-Control-Expose-Headers", options.expose);
  res.setHeader("Access-Control-Max-Age", "600");
  return true;
}

function offlineCors(req, res) {
  return secureCors(req, res);
}

function agentCors(req, res) {
  return secureCors(req, res, { expose: "X-Stage-Name, X-Stage-Mime" });
}

function parseCookies(header) {
  const out = Object.create(null);
  for (const part of String(header || "").split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const name = part.slice(0, eq).trim();
    if (!name) continue;
    let value = part.slice(eq + 1).trim();
    try { value = decodeURIComponent(value); } catch (err) { /* оставляем как есть */ }
    out[name] = value;
  }
  return out;
}

function bearerFrom(req) {
  const match = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || "").trim());
  return match ? match[1].trim() : "";
}

function requestAuth(req, method, options) {
  const opts = options || {};
  const origin = req.headers.origin;
  const hasOrigin = typeof origin === "string" && origin.length > 0;
  if (hasOrigin && !ALLOWED_ORIGINS.has(origin)) {
    return { ok: false, status: 403, code: "forbiddenOrigin", error: "Forbidden origin" };
  }
  if (opts.requireOrigin && !hasOrigin) {
    return { ok: false, status: 403, code: "forbiddenOrigin", error: "Forbidden origin" };
  }
  if (tokenEquals(bearerFrom(req))) return { ok: true, via: "bearer" };
  if (tokenEquals(parseCookies(req.headers.cookie)[COOKIE_NAME])) {
    if (hasOrigin) return { ok: true, via: "cookie" };
    if (method === "GET" || method === "HEAD" || method === "OPTIONS") return { ok: true, via: "cookie" };
    return {
      ok: false, status: 403, code: "forbiddenOrigin",
      error: "Для изменяющего запроса с cookie нужен Origin редактора."
    };
  }
  return {
    ok: false, status: 401, code: "unauthorized",
    error: "Требуется авторизация: откройте редактор через START-EDITOR или используйте токен локального моста."
  };
}

function unauthorizedJson(res, auth) {
  if (auth.status === 401) res.setHeader("WWW-Authenticate", 'Bearer realm="unk-editor"');
  json(res, auth.status || 401, { ok: false, error: auth.error || "unauthorized", code: auth.code || "unauthorized" });
}

function rejectBadOrigin(res) {
  res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Forbidden origin");
}

async function handleAgentStage(req, res, url) {
  if (!agentCors(req, res)) {
    rejectBadOrigin(res);
    return;
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  const auth = requestAuth(req, req.method);
  if (!auth.ok) {
    unauthorizedJson(res, auth);
    return;
  }
  const id = String(url.searchParams.get("id") || "");

  if (req.method === "POST" && !id) {
    let name = "file";
    try { name = decodeURIComponent(String(req.headers["x-file-name"] || "file")); } catch (err) { name = "file"; }
    name = name.replace(/[\\/\x00-\x1f\x7f]/g, "_").slice(0, 200) || "file";
    let mime = String(req.headers["x-file-mime"] || req.headers["content-type"] || "")
      .split(";")[0].trim().toLowerCase();
    if (!mime || mime === "application/octet-stream") {
      mime = MIME_BY_EXT[path.extname(name).toLowerCase()] || "application/octet-stream";
    }
    const stageId = crypto.randomBytes(12).toString("hex");
    const paths = stagePaths(stageId);
    const part = paths.blob + ".part";
    let size = 0;
    try {
      stageCleanup();
      fs.mkdirSync(STAGE_DIR, { recursive: true });
      size = await receiveToFile(req, part, STAGE_LIMIT);
      if (!size) {
        try { fs.unlinkSync(part); } catch (err) { /* ignore */ }
        json(res, 422, { ok: false, error: "Пустой файл." });
        return;
      }
      fs.renameSync(part, paths.blob);
      await fs.promises.writeFile(paths.meta, JSON.stringify({
        id: stageId, name, mime, size, createdAt: Date.now()
      }), { encoding: "utf8", mode: 0o600 });
    } catch (err) {
      for (const file of [part, paths.blob, paths.meta]) {
        try { fs.unlinkSync(file); } catch (cleanupErr) { /* ignore */ }
      }
      if (err && err.status === 413) {
        json(res, 413, { ok: false, error: "Файл больше 1,5 ГБ." });
      } else if (err && err.status === 500) {
        json(res, 500, { ok: false, error: "Не удалось сохранить временный файл." });
      } else {
        json(res, 400, { ok: false, error: "Файл повреждён или загрузка прервана." });
      }
      return;
    }
    json(res, 201, { ok: true, id: stageId, name, mime, size });
    return;
  }

  if (req.method === "GET" && id) {
    const meta = stageReadMeta(id);
    if (!meta) {
      json(res, 404, { ok: false, error: "Файл не найден или уже использован." });
      return;
    }
    let stat;
    try { stat = await fs.promises.stat(stagePaths(id).blob); } catch (err) {
      json(res, 404, { ok: false, error: "Файл не найден." });
      return;
    }
    res.writeHead(200, {
      "Content-Type": meta.mime || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Stage-Name": encodeURIComponent(meta.name || "file"),
      "X-Stage-Mime": encodeURIComponent(meta.mime || "")
    });
    const stream = fs.createReadStream(stagePaths(id).blob);
    stream.on("error", () => { try { res.destroy(); } catch (err) { /* ignore */ } });
    stream.pipe(res);
    return;
  }

  if (req.method === "DELETE" && id) {
    if (!/^[a-f0-9]{16,64}$/.test(id)) {
      json(res, 404, { ok: false, error: "not found" });
      return;
    }
    const paths = stagePaths(id);
    for (const file of [paths.blob, paths.meta]) {
      try { fs.unlinkSync(file); } catch (err) { /* уже удалён */ }
    }
    json(res, 200, { ok: true });
    return;
  }

  json(res, 400, { ok: false, error: "bad stage request" });
}

function offlineFilePaths(id) {
  return {
    blob: path.join(OFFLINE_FILES_DIR, id + ".bin"),
    meta: path.join(OFFLINE_FILES_DIR, id + ".json")
  };
}

function offlineFileMeta(id) {
  try {
    const meta = JSON.parse(fs.readFileSync(offlineFilePaths(id).meta, "utf8"));
    return meta && typeof meta === "object" ? meta : null;
  } catch (err) {
    return null;
  }
}

function offlineDeleteProjectFiles(projectId) {
  try {
    for (const name of fs.readdirSync(OFFLINE_FILES_DIR)) {
      if (!name.endsWith(".json")) continue;
      const id = name.slice(0, -5);
      const meta = offlineFileMeta(id);
      if (!meta || meta.projectId !== projectId) continue;
      const paths = offlineFilePaths(id);
      try { fs.unlinkSync(paths.blob); } catch (err) { /* уже удалён */ }
      try { fs.unlinkSync(paths.meta); } catch (err) { /* уже удалён */ }
    }
  } catch (err) {
    /* каталога файлов ещё нет */
  }
}

async function handleOfflineApi(req, res, url) {
  if (!offlineCors(req, res)) {
    rejectBadOrigin(res);
    return;
  }
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  const auth = requestAuth(req, req.method);
  if (!auth.ok) {
    unauthorizedJson(res, auth);
    return;
  }

  if (url.pathname === "/api/offline/projects" && req.method === "GET") {
    const projects = Object.values(offlineState.projects)
      .map(offlineSummary)
      .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    json(res, 200, { ok: true, projects });
    return;
  }

  if (url.pathname === "/api/offline/project") {
    if (req.method === "GET") {
      const id = String(url.searchParams.get("id") || "");
      const project = offlineState.projects[id];
      if (!project) {
        json(res, 404, { ok: false, error: "not found", code: "notFound" });
        return;
      }
      json(res, 200, { ok: true, project });
      return;
    }
    if (req.method === "POST") {
      let data;
      try {
        data = await readJson(req, 48 * 1024 * 1024);
      } catch (err) {
        json(res, err.status === 413 ? 413 : 400, { ok: false, error: "bad json", code: "badJson" });
        return;
      }
      const action = String(data.action || "save");
      const raw = data.project && typeof data.project === "object" ? data.project : {};
      const id = String(raw.id || data.id || "");
      if (!offlineId(id)) {
        json(res, 422, { ok: false, error: "bad project id", code: "badId" });
        return;
      }
      const now = new Date().toISOString();
      const fail = (err) => {
        if (err && err.status) {
          const body = { ok: false, error: err.message, code: err.code || "error" };
          if (err.currentRev != null) body.currentRev = err.currentRev;
          json(res, err.status, body);
        } else {
          console.error("Не удалось сохранить projects.json: " + (err && err.message || err));
          json(res, 500, { ok: false, error: "Не удалось сохранить проекты на диск.", code: "storageFailed" });
        }
      };
      if (action === "delete") {
        try {
          const removed = await withOfflineMutation(async () => {
            const old = offlineState.projects[id];
            if (!old) return false;
            delete offlineState.projects[id];
            try {
              await offlinePersist();
            } catch (err) {
              offlineState.projects[id] = old;
              throw err;
            }
            return true;
          });
          offlineDeleteProjectFiles(id);
          json(res, 200, { ok: true, removed });
        } catch (err) { fail(err); }
        return;
      }
      if (action === "create") {
        try {
          const project = await withOfflineMutation(async () => {
            if (offlineState.projects[id]) throw bridgeHttpError(409, "already exists", "exists");
            const created = Object.assign({}, raw, { id, rev: 1, createdAt: now, updatedAt: now });
            offlineState.projects[id] = created;
            try {
              await offlinePersist();
            } catch (err) {
              delete offlineState.projects[id];
              throw err;
            }
            return created;
          });
          json(res, 201, { ok: true, project });
        } catch (err) { fail(err); }
        return;
      }
      if (action === "save") {
        try {
          const project = await withOfflineMutation(async () => {
            const old = offlineState.projects[id];
            if (!old) throw bridgeHttpError(404, "not found", "notFound");
            const rawExpected = data.expectedRev;
            const expected = typeof rawExpected === "string" && /^\d+$/.test(rawExpected)
              ? Number(rawExpected)
              : rawExpected;
            if (!Number.isInteger(expected) || expected < 0) {
              throw bridgeHttpError(400,
                "Для сохранения нужен expectedRev — ревизия проекта, с которой начато редактирование.",
                "expectedRevRequired");
            }
            const currentRev = Number(old.rev) || 0;
            if (expected !== currentRev) {
              const err = bridgeHttpError(409,
                "Проект уже сохранён в другой вкладке (на диске rev " + currentRev + ", у вас " + expected +
                "). Обновите редактор, чтобы не затереть чужие изменения.",
                "conflict");
              err.currentRev = currentRev;
              throw err;
            }
            const updated = Object.assign({}, raw, {
              id,
              rev: currentRev + 1,
              createdAt: old.createdAt || now,
              updatedAt: now
            });
            offlineState.projects[id] = updated;
            try {
              await offlinePersist();
            } catch (err) {
              offlineState.projects[id] = old;
              throw err;
            }
            return updated;
          });
          json(res, 200, { ok: true, project });
        } catch (err) { fail(err); }
        return;
      }
      json(res, 400, { ok: false, error: "unknown action" });
      return;
    }
    json(res, 405, { ok: false, error: "method not allowed" });
    return;
  }

  if (url.pathname === "/api/offline/upload" && req.method === "POST") {
    const projectId = String(url.searchParams.get("project") || "");
    if (!offlineState.projects[projectId]) {
      json(res, 404, { ok: false, error: "project not found", code: "notFound" });
      return;
    }
    const headerId = String(req.headers["x-file-id"] || "");
    const id = offlineId(headerId) ? headerId : crypto.randomBytes(12).toString("hex");
    let name = "file";
    try { name = decodeURIComponent(String(req.headers["x-file-name"] || "file")); } catch (err) { name = "file"; }
    name = name.replace(/[\\/\x00-\x1f\x7f]/g, "_").slice(0, 200) || "file";
    let mime = String(req.headers["content-type"] || "application/octet-stream").split(";")[0].trim().toLowerCase();
    if (!mime) mime = "application/octet-stream";
    const paths = offlineFilePaths(id);
    const part = paths.blob + ".part";
    const metaPart = paths.meta + ".part";
    const hadMeta = fs.existsSync(paths.meta);
    let blobReplaced = false;
    let size = 0;
    try {
      fs.mkdirSync(OFFLINE_FILES_DIR, { recursive: true });
        size = await receiveToFile(req, part, STAGE_LIMIT);
      if (!size) {
        try { fs.unlinkSync(part); } catch (err) { /* ignore */ }
        json(res, 422, { ok: false, error: "empty file", code: "emptyFile" });
        return;
      }
      await fs.promises.writeFile(metaPart, JSON.stringify({
        id,
        projectId,
        name,
        mime,
        size,
        createdAt: Date.now()
      }), { encoding: "utf8", mode: 0o600 });
      fs.renameSync(part, paths.blob);
      blobReplaced = true;
      fs.renameSync(metaPart, paths.meta);
    } catch (err) {
      for (const file of [part, metaPart]) {
        try { fs.unlinkSync(file); } catch (cleanupErr) { /* ignore */ }
      }
      if (blobReplaced && !hadMeta) {
        try { fs.unlinkSync(paths.blob); } catch (cleanupErr) { /* ignore */ }
      }
      if (err && err.status === 413) {
        json(res, 413, { ok: false, error: "file too large", code: "tooLarge" });
      } else if (err && err.status === 400) {
        json(res, 400, { ok: false, error: "upload interrupted", code: "badUpload" });
      } else {
        json(res, 500, { ok: false, error: "upload failed", code: "uploadFailed" });
      }
      return;
    }
    json(res, 201, { ok: true, file: { id, name, mime, size } });
    return;
  }

  if ((url.pathname === "/api/offline/file" || url.pathname.startsWith("/api/offline/file/")) && req.method === "GET") {
    const id = String(url.searchParams.get("id") || "");
    const projectId = String(url.searchParams.get("project") || "");
    if (!offlineId(id)) {
      json(res, 404, { ok: false, error: "not found", code: "notFound" });
      return;
    }
    const meta = offlineFileMeta(id);
    const target = offlineFilePaths(id).blob;
    if (!meta || (projectId && meta.projectId !== projectId) || !fs.existsSync(target)) {
      json(res, 404, { ok: false, error: "not found", code: "notFound" });
      return;
    }
    let stat;
    try { stat = await fs.promises.stat(target); } catch (err) {
      json(res, 404, { ok: false, error: "not found", code: "notFound" });
      return;
    }
    const mime = meta.mime || "application/octet-stream";
    const inline = /^(image|audio|video)\//.test(mime) || mime === "application/pdf";
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": stat.size,
      "Content-Disposition": (inline ? "inline" : "attachment") + "; filename*=UTF-8''" + encodeURIComponent(meta.name || "file"),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff"
    });
    const stream = fs.createReadStream(target);
    stream.on("error", () => { try { res.destroy(); } catch (err) { /* ignore */ } });
    stream.pipe(res);
    return;
  }

  json(res, 404, { ok: false, error: "not found" });
}

async function translateViaGoogle(texts, lang, sourceLang) {
  const marker = "<<<UNK>>>";
  const q = texts.join("\n" + marker + "\n");
  const code = (value) => value === "zh" ? "zh-CN" : value;
  const response = await fetch("https://translate.googleapis.com/translate_a/single", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0" },
    body: new URLSearchParams({ client: "gtx", sl: code(sourceLang), tl: code(lang), dt: "t", q }).toString(),
    signal: AbortSignal.timeout(30000)
  });
  if (!response.ok) throw new Error("Google Translate HTTP " + response.status);
  const data = await response.json();
  const translated = (data[0] || []).map((part) => part[0] || "").join("");
  const parts = translated.split(marker).map((part) => part.trim());
  if (parts.length !== texts.length) throw new Error("Google Translate вернул не тот формат.");
  return parts;
}

async function bridgeTranslate(texts, lang, sourceLang) {
  let googleError = null;
  try {
    return { translations: await translateViaGoogle(texts, lang, sourceLang), engine: "google" };
  } catch (err) {
    googleError = err;
  }
  try {
    return { translations: await translateViaMyMemory(texts, lang, sourceLang), engine: "mymemory" };
  } catch (err) { /* оба сервиса недоступны */ }
  throw googleError || new Error("Сервис перевода недоступен.");
}

function splitTranslationText(text, maxBytes) {
  const encoder = new TextEncoder();
  const out = [];
  let current = "";
  for (const word of String(text).split(/\s+/)) {
    const next = current ? current + " " + word : word;
    if (encoder.encode(next).length > maxBytes && current) {
      out.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current.trim()) out.push(current);
  return out.length ? out : [String(text).slice(0, 450)];
}

async function translateViaMyMemory(texts, lang, sourceLang) {
  const result = [];
  const sourceCode = sourceLang === "zh" ? "zh-CN" : sourceLang;
  const targetCode = lang === "zh" ? "zh-CN" : lang;
  for (const text of texts) {
    const parts = [];
    for (const chunk of splitTranslationText(text, 450)) {
      const url = "https://api.mymemory.translated.net/get?q=" + encodeURIComponent(chunk) +
        "&langpair=" + encodeURIComponent(sourceCode + "|" + targetCode);
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error("MyMemory HTTP " + response.status);
      const data = await response.json();
      if (Number(data.responseStatus) !== 200) throw new Error(String(data.responseDetails || "MyMemory error"));
      parts.push(String(data.responseData && data.responseData.translatedText || ""));
    }
    result.push(parts.join(" "));
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return result;
}

function editorHtml() {
  const html = fs.readFileSync(EDITOR_FILE, "utf8");
  // Только same-origin: cookie авторизации не должна уходить на другой хост/порт.
  const inject = "<script>window.UNK_EDITOR_BRIDGE = true;" +
    "window.UNK_EDITOR_OFFLINE_BRIDGE = window.location.origin;</script>\n";
  return html.replace("</head>", inject + "</head>");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://" + HOST + ":" + PORT + "/");

  if (req.method === "GET" && url.pathname === "/auth") {
    const candidate = String(url.searchParams.get("token") || "");
    if (!tokenEquals(candidate)) {
      res.writeHead(401, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer"
      });
      res.end("Неверный или устаревший токен. Запустите редактор через START-EDITOR.cmd.");
      return;
    }
    res.writeHead(302, {
      "Location": "/",
      "Set-Cookie": COOKIE_NAME + "=" + encodeURIComponent(TOKEN) + "; HttpOnly; SameSite=Strict; Path=/",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer"
    });
    res.end();
    return;
  }

  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/editor" || url.pathname === "/editor.html" || url.pathname === "/unk-editor-1.0.html")) {
    const auth = requestAuth(req, "GET");
    if (!auth.ok) {
      res.writeHead(auth.status || 401, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy": "frame-ancestors 'none'"
      });
      res.end("<!doctype html><html lang=\"ru\"><head><meta charset=\"utf-8\"><title>UNK — редактор закрыт</title></head>" +
        "<body style=\"font:16px/1.6 Segoe UI,Arial,sans-serif;max-width:620px;margin:12vh auto;padding:0 24px\">" +
        "<h1 style=\"font-size:24px\">Редактор UNK закрыт</h1>" +
        "<p>У этой вкладки нет действующей авторизации локального моста. Закройте её и откройте редактор через <b>START-EDITOR.cmd</b> (или запустите <b>node tools/editor-bridge.js</b> заново).</p>" +
        "<p>Старая закладка на этот адрес после перезапуска моста не подойдёт: токен меняется при каждом запуске.</p>" +
        "</body></html>");
      return;
    }
    try {
      const html = editorHtml();
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Length": Buffer.byteLength(html),
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "frame-ancestors 'none'"
      });
      res.end(html);
    } catch (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Не найден офлайн-редактор: " + EDITOR_FILE);
    }
    return;
  }
  if (req.method === "GET" && url.pathname === "/health") {
    const open = openEditors();
    json(res, 200, { ok: true, editor: open.length > 0, editors: open.length, port: PORT });
    return;
  }
  if (url.pathname === "/api/agent/status") {
    if (!agentCors(req, res)) {
      rejectBadOrigin(res);
      return;
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method !== "GET") {
      json(res, 405, { ok: false, error: "method not allowed" });
      return;
    }
    const auth = requestAuth(req, "GET");
    if (!auth.ok) {
      unauthorizedJson(res, auth);
      return;
    }
    const open = openEditors();
    json(res, 200, {
      ok: true,
      port: PORT,
      editor: open.length > 0,
      editors: open.length,
      defaultEditorId: open.length === 1 ? open[0].editorId : null,
      connections: open.map(editorInfo)
    });
    return;
  }
  if (url.pathname === "/api/agent/stage") {
    await handleAgentStage(req, res, url);
    return;
  }
  if (url.pathname.startsWith("/api/offline/")) {
    await handleOfflineApi(req, res, url);
    return;
  }
  if (url.pathname === "/api/translate") {
    if (!agentCors(req, res)) {
      rejectBadOrigin(res);
      return;
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const auth = requestAuth(req, req.method);
    if (!auth.ok) {
      unauthorizedJson(res, auth);
      return;
    }
    if (req.method !== "POST") {
      json(res, 405, { ok: false, error: "method not allowed" });
      return;
    }
    if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers["content-type"] || ""))) {
      json(res, 415, { ok: false, error: "Content-Type должен быть application/json." });
      return;
    }
    try {
      const data = await readJson(req, 512 * 1024);
      const lang = String(data.lang || "").toLowerCase();
      const sourceLang = String(data.sourceLang || data.source || "ru").toLowerCase();
      const texts = Array.isArray(data.texts) ? data.texts.map((item) => String(item)) : [];
      if (!TRANSLATE_LANGS.includes(lang) || !TRANSLATE_LANGS.includes(sourceLang) || lang === sourceLang ||
        !texts.length || texts.length > 40 || texts.some((text) => text.length > 4000)) {
        json(res, 422, { ok: false, error: "Некорректные параметры перевода." });
        return;
      }
      const result = await bridgeTranslate(texts, lang, sourceLang);
      json(res, 200, { ok: true, lang, sourceLang, translations: result.translations, engine: result.engine });
    } catch (err) {
      json(res, 502, { ok: false, error: "Сервис перевода недоступен." });
    }
    return;
  }
  if (url.pathname === "/api/agent/execute") {
    if (!agentCors(req, res)) {
      rejectBadOrigin(res);
      return;
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const auth = requestAuth(req, req.method);
    if (!auth.ok) {
      unauthorizedJson(res, auth);
      return;
    }
    if (req.method !== "POST") {
      json(res, 405, { ok: false, error: "method not allowed" });
      return;
    }
    if (!/^application\/json(?:\s*;|$)/i.test(String(req.headers["content-type"] || ""))) {
      return json(res, 415, { ok: false, error: "Content-Type должен быть application/json." });
    }
    try {
      const data = await readJson(req, 2 * 1024 * 1024);
      const op = String(data.op || "");
      if (!op) return json(res, 400, { ok: false, error: "Нужна операция op." });
      let client = String(data.client || "").trim();
      if (!client && req.headers["x-agent-name"]) {
        try { client = decodeURIComponent(String(req.headers["x-agent-name"])); }
        catch (err) { client = String(req.headers["x-agent-name"]); }
      }
      client = (client || "внешний агент").slice(0, 80);
      const headerEditor = req.headers["x-editor-id"];
      const requestedEditor = String(data.editorId || (headerEditor ? String(headerEditor) : "") || "").trim();
      const selected = pickEditor(requestedEditor);
      if (selected.error) throw selected.error;
      const result = await sendOperation(op, data.args && typeof data.args === "object" ? data.args : {}, client, selected.target);
      json(res, 200, { ok: true, result });
    } catch (err) {
      const body = { ok: false, error: err.message || String(err), code: err.code || "error" };
      if (err.editors) body.editors = err.editors;
      if (err.requestedEditorId) body.requestedEditorId = err.requestedEditorId;
      json(res, err.status || 500, body);
    }
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

server.on("upgrade", (req, socket) => {
  const url = new URL(req.url, "http://" + HOST + ":" + PORT + "/");
  if (url.pathname !== "/editor-socket") {
    socket.destroy();
    return;
  }
  const auth = requestAuth(req, "GET", { requireOrigin: true });
  if (!auth.ok) {
    socket.write("HTTP/1.1 " + auth.status + " " + (auth.status === 401 ? "Unauthorized" : "Forbidden") +
      "\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n");
    socket.destroy();
    return;
  }
  const key = req.headers["sec-websocket-key"];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1")
    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")
    .digest("base64");
  socket.write(
    "HTTP/1.1 101 Switching Protocols\r\n" +
    "Upgrade: websocket\r\n" +
    "Connection: Upgrade\r\n" +
    "Sec-WebSocket-Accept: " + accept + "\r\n\r\n"
  );
  socket.setNoDelay(true);
  const editorId = "ed_" + crypto.randomBytes(6).toString("hex");
  const conn = createSocket(socket, editorId);
  editorConnections.add(conn);
  conn.sendJson({ type: "welcome", protocol: 2, editorId });
});

server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error("Порт " + PORT + " уже занят. Возможно, мост уже запущен.");
  } else {
    console.error("Ошибка моста:", err.message);
  }
  process.exit(1);
});

const stageTimer = setInterval(() => stageCleanup(), 15 * 60 * 1000);
stageTimer.unref();

let shuttingDown = false;
function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(stageTimer);
  stageCleanup({ all: true });
  try { server.close(() => process.exit(0)); } catch (err) { process.exit(0); }
  setTimeout(() => process.exit(0), 1800).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("exit", () => { try { stageCleanup({ all: true }); } catch (err) { /* ignore */ } });

server.listen(PORT, HOST, () => {
  try {
    writeTokenFile(TOKEN);
  } catch (err) {
    console.error("Не удалось сохранить токен моста (" + tokenFilePath() + "): " + (err && err.message || err));
    try { server.close(); } catch (closeErr) { /* ignore */ }
    process.exit(1);
  }
  stageCleanup({ all: true });
  const page = "http://" + HOST + ":" + PORT + "/";
  const authPage = page + "auth?token=" + encodeURIComponent(TOKEN);
  console.log("UNK editor bridge: " + page);
  console.log("Токен доступа: " + tokenFilePath() + " (читается CLI и MCP автоматически)");
  console.log("MCP-сервер: node tools/editor-mcp.js (для агента)");
  console.log("Редактор: " + EDITOR_FILE);
  if (!noOpen) {
    if (process.platform === "win32") {
      spawn("cmd.exe", ["/c", "start", "", authPage], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [authPage], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [authPage], { detached: true, stdio: "ignore" }).unref();
    }
  }
});
