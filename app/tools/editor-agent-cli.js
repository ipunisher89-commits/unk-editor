#!/usr/bin/env node
"use strict";

/**
 * Офлайн-CLI для ИИ-агента: работает поверх локального моста без MCP-настройки.
 *
 *   node tools\editor-agent-cli.js help
 *   node tools\editor-agent-cli.js status
 *   node tools\editor-agent-cli.js --editor <editorId> status
 *   node tools\editor-agent-cli.js call project.create @args.json
 *   node tools\editor-agent-cli.js call project.create @args.json
 *   node tools\editor-agent-cli.js upload <sectionId> <path>
 *   node tools\editor-agent-cli.js export <path.unk> [unk|legacy]
 *   node tools\editor-agent-cli.js import <path.unk>
 *
 * Токен моста CLI читает из пользовательского файла (или UNK_EDITOR_TOKEN).
 * В полном комплекте node можно заменить на .\runtime\node.exe.
 */

const fs = require("node:fs");
const path = require("node:path");
const client = require("./lib/bridge-client.js");

const RUN_NODE = fs.existsSync(path.join(__dirname, "..", "runtime", "node.exe")) ? ".\\runtime\\node.exe" : "node";
const CLIENT_NAME = "UNK CLI-агент";

function printHelp() {
  const example = (args) => "  " + RUN_NODE + " .\\tools\\editor-agent-cli.js " + args;
  console.log([
    "UNK editor — CLI для ИИ-агента (работает с уже открытым редактором).",
    "",
    "Команды:",
    "  help                                  эта справка",
    "  editors                               подключённые вкладки и их editorId",
    "  status                                состояние выбранной вкладки и активного проекта",
    "  list                                  список проектов",
    "  get [projectId]                       JSON проекта целиком",
    "  check [projectId]                     проверка проекта",
    "  call <op> [jsonArgs|@file.json]       любая операция API редактора",
    "  upload <sectionId> <localFilePath>    загрузить файл с компьютера в раздел",
    "  export <outputPath> [unk|legacy]      сохранить готовый .unk или .zip для сайта",
    "  import <localFilePath>                импортировать .unk/.zip в новый проект",
    "",
    "Выбор вкладки:",
    "  --editor <editorId>                   явно выбрать вкладку (или переменная UNK_EDITOR_ID)",
    "  Если вкладка одна, она выбирается автоматически. Если вкладок несколько, а editorId не",
    "  указан, команда вернёт список вкладок и код 409, чтобы не изменить не ту вкладку.",
    "",
    "Примеры (работают в cmd.exe и PowerShell):",
    example("editors"),
    example("status"),
    example("--editor ed_... status"),
    example("call file.list"),
    example("upload sec_... C:\\foto\\photo.jpg"),
    example("export C:\\Users\\me\\Documents\\Моё дело.unk"),
    "",
    "JSON-аргументы передавайте файлом в UTF-8 — кавычки и кириллица не ломаются",
    "ни в cmd.exe, ни в PowerShell:",
    "  создайте args.json с текстом {\"template\":\"case\",\"title\":\"Моё дело\"}",
    example("call project.create @args.json"),
    "",
    "Токен доступа CLI находит сам в пользовательском файле токена; передавать его в команду не нужно.",
    "Полный список операций и аргументов — в AGENT.md рядом с этим комплектом.",
    "Если MCP уже подключён — используйте 45 инструментов unk-editor вместо CLI."
  ].join("\n"));
}

function parseArgs(raw) {
  let editorId = client.editorIdFromEnv();
  const positional = [];
  for (let i = 0; i < raw.length; i++) {
    const arg = raw[i];
    if (arg === "--editor") {
      editorId = raw[++i] || "";
      continue;
    }
    if (arg.startsWith("--editor=")) {
      editorId = arg.slice("--editor=".length);
      continue;
    }
    positional.push(arg);
  }
  return { editorId, positional };
}

async function main() {
  const { editorId, positional } = parseArgs(process.argv.slice(2));
  const [cmd = "help", ...rest] = positional;
  const call = (op, args) => client.callOperation(op, args || {}, { client: CLIENT_NAME, editorId });

  if (cmd === "help" || cmd === "--help" || cmd === "-h") { printHelp(); return; }
  if (cmd === "editors") {
    const info = await client.status();
    const connections = Array.isArray(info.connections) ? info.connections : [];
    console.log(JSON.stringify({
      ok: info.ok,
      port: info.port,
      editors: connections.length,
      defaultEditorId: connections.length === 1 ? connections[0].editorId : null,
      connections
    }, null, 2));
    return;
  }
  if (cmd === "status") { console.log(JSON.stringify(await call("state", {}), null, 2)); return; }
  if (cmd === "list") { console.log(JSON.stringify(await call("project.list", {}), null, 2)); return; }
  if (cmd === "get") {
    console.log(JSON.stringify(await call("project.get", rest[0] ? { id: rest[0] } : {}), null, 2));
    return;
  }
  if (cmd === "check") {
    console.log(JSON.stringify(await call("project.check", rest[0] ? { id: rest[0] } : {}), null, 2));
    return;
  }
  if (cmd === "call") {
    const op = String(rest[0] || "");
    if (!op) throw new Error("Нужно имя операции: call <op> [jsonArgs].");
    let raw = rest[1];
    if (raw && raw.startsWith("@")) raw = fs.readFileSync(path.resolve(raw.slice(1)), "utf8");
    const args = raw ? JSON.parse(raw) : {};
    console.log(JSON.stringify(await call(op, args), null, 2));
    return;
  }
  if (cmd === "upload") {
    const sectionId = String(rest[0] || "");
    if (!sectionId || !rest[1]) throw new Error("Использование: upload <sectionId> <localFilePath>");
    const staged = await client.stageLocalFile(rest[1]);
    try {
      const result = await call("file.add", { sectionId, stagedId: staged.id, name: staged.name, mime: staged.mime });
      console.log(JSON.stringify(result, null, 2));
    } finally {
      await client.discardStage(staged.id);
    }
    return;
  }
  if (cmd === "import") {
    if (!rest[0]) throw new Error("Использование: import <localFilePath>");
    const staged = await client.stageLocalFile(rest[0]);
    try {
      const result = await call("project.import", { stagedId: staged.id, name: staged.name, mime: staged.mime });
      console.log(JSON.stringify(result, null, 2));
    } finally {
      await client.discardStage(staged.id);
    }
    return;
  }
  if (cmd === "export") {
    const format = rest[1] === "legacy" ? "legacy" : "unk";
    const result = await client.projectExport({ path: rest[0], format }, { editorId, client: CLIENT_NAME });
    console.log(JSON.stringify({
      path: result.path,
      format: result.format,
      size: result.size,
      project: result.project
    }, null, 2));
    return;
  }
  throw new Error("Неизвестная команда «" + cmd + "». Запустите help.");
}

main().catch((err) => {
  console.error("Ошибка: " + (err && err.message || err));
  process.exit(1);
});
