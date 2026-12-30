#!/usr/bin/env node
"use strict";

/**
 * Готовит подключение ИИ-агента к переносимому комплекту UNK-editor.
 * Создаёт конфиги MCP с абсолютными путями именно этой папки и копирует
 * готовый JSON в буфер обмена. Ничего в чужих настройках не меняет.
 */

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const runtime = process.env.UNK_EDITOR_RUNTIME || path.join(ROOT, "runtime", "node.exe");
const command = fs.existsSync(runtime) ? runtime : process.execPath;
const mcpScript = path.join(ROOT, "tools", "editor-mcp.js");
const bridgeUrl = process.env.UNK_EDITOR_BRIDGE_URL || "http://127.0.0.1:4318";

if (!fs.existsSync(mcpScript)) {
  console.error("Не найден tools/editor-mcp.js. Распакуйте архив комплекта целиком.");
  process.exit(1);
}

const server = {
  command,
  args: [mcpScript],
  env: { UNK_EDITOR_BRIDGE_URL: bridgeUrl }
};
if (process.env.UNK_EDITOR_ID) server.env.UNK_EDITOR_ID = process.env.UNK_EDITOR_ID;
if (process.env.UNK_EDITOR_TOKEN_FILE) server.env.UNK_EDITOR_TOKEN_FILE = process.env.UNK_EDITOR_TOKEN_FILE;
const generic = { mcpServers: { "unk-editor": server } };
const vscode = { servers: { "unk-editor": Object.assign({ type: "stdio" }, server) } };
const genericText = JSON.stringify(generic, null, 2) + "\n";

function write(relative, text) {
  const target = path.join(ROOT, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text, "utf8");
  return target;
}

function copyText(text) {
  if (process.platform !== "win32") return false;
  const temp = path.join(ROOT, ".mcp-clipboard.tmp");
  try {
    fs.writeFileSync(temp, text, "utf8");
    const ps = spawnSync("powershell.exe", [
      "-NoProfile", "-NonInteractive", "-Command",
      "$p=$env:UNK_CLIP_FILE; $t=[System.IO.File]::ReadAllText($p,[System.Text.Encoding]::UTF8); Set-Clipboard -Value $t"
    ], { env: Object.assign({}, process.env, { UNK_CLIP_FILE: temp }), stdio: "ignore" });
    return ps.status === 0;
  } catch (err) {
    return false;
  } finally {
    try { fs.unlinkSync(temp); } catch (err) { /* ignore */ }
  }
}

const files = [];
files.push(write("mcp-config.json", genericText));
files.push(write(".mcp.json", genericText));
files.push(write(path.join(".cursor", "mcp.json"), genericText));
files.push(write(path.join(".vscode", "mcp.json"), JSON.stringify(vscode, null, 2) + "\n"));
files.push(write("AGENT-PROMPT.txt",
  "Прочитай файл \"" + path.join(ROOT, "AGENT.md") + "\" и начни делать проект в редакторе UNK.\n" +
  "Редактор уже запущен через START-EDITOR.cmd (окно редактора должно быть открыто).\n" +
  "Собери материал, заполни проект, проверь его и сохрани готовый .unk на компьютер через project_export.\n"));

async function main() {
  const copied = copyText(genericText);
  let statusText = "не удалось проверить";
  try {
    const res = await fetch(bridgeUrl + "/health", { signal: AbortSignal.timeout(1000) });
    const data = await res.json();
    statusText = data.ok && data.editor ? "запущен, редактор подключён" : data.ok ? "мост запущен, но вкладка редактора ещё не открыта" : "не отвечает";
  } catch (err) { statusText = "не запущен"; }

  console.log("UNK — подключение ИИ-агента");
  console.log("Папка комплекта: " + ROOT);
  console.log("Редактор сейчас: " + statusText);
  console.log("");
  console.log("Готовый MCP-конфиг создан:");
  for (const file of files) console.log("  " + file);
  console.log("");
  console.log(copied
    ? "JSON скопирован в буфер обмена (Ctrl+V в настройках MCP вашего агента)."
    : "Скопируйте содержимое mcp-config.json в настройки MCP вашего агента.");
  console.log("");
  console.log("Что делать дальше:");
  console.log("  1. Если редактор ещё не запущен — закройте это окно и откройте START-EDITOR.cmd.");
  console.log("  2. Откройте настройки MCP своего агента и добавьте сервер unk-editor:");
  console.log("     • Claude Desktop / Cursor / другие MCP-клиенты: вставьте JSON из mcp-config.json");
  console.log("       (секция mcpServers → unk-editor) в их конфиг MCP.");
  console.log("     • Claude Code / Cursor, открытые в папке комплекта: .mcp.json и .cursor\\mcp.json уже готовы.");
  console.log("     • VS Code: .vscode\\mcp.json уже готов (секция servers).");
  console.log("     • Агент без MCP, но с доступом к файлам и командам: дайте ему AGENT-PROMPT.txt");
  console.log("       или просто попросите прочитать AGENT.md — он сможет работать через CLI/HTTP.");
  console.log("  3. Перезапустите агента и напишите: «Начинай делать проект в редакторе».");
  console.log("");
  console.log("Если перенесёте папку комплекта в другое место — снова запустите CONNECT-AGENT.cmd.");
}

main().catch((err) => {
  console.error("Ошибка подготовки подключения:", err && err.message || err);
  process.exit(1);
});
