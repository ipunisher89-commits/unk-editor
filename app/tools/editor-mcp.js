#!/usr/bin/env node
"use strict";

/**
 * MCP-сервер для внешнего агента редактора UNK.
 *
 * Транспорт: JSON-RPC 2.0, по одному сообщению на строку в stdio.
 * Команды пересылаются в уже запущенный локальный мост и открытую вкладку:
 *
 *   node tools/editor-bridge.js     # открывает редактор
 *   node tools/editor-mcp.js        # этот адаптер (его запускает MCP-клиент)
 */

const readline = require("node:readline");
const fs = require("node:fs");
const path = require("node:path");
const client = require("./lib/bridge-client.js");

let clientName = "MCP-клиент";
let protocolVersion = "2024-11-05";
let editorVersion = "1.4.0";
try {
  const modelFile = path.join(__dirname, "..", "site", "assets", "editor", "core", "model.js");
  if (fs.existsSync(modelFile)) {
    const match = fs.readFileSync(modelFile, "utf8").match(/const EDITOR_VERSION = "([^"]+)"/);
    if (match) editorVersion = match[1];
  }
} catch (_) { /* в комплекте версия берётся из значения по умолчанию */ }

const itemSchema = {
  type: "array",
  items: {
    type: "object",
    properties: { fileId: { type: "string" }, caption: { type: "string" } },
    required: ["fileId"],
    additionalProperties: false
  }
};

const tools = [
  ["editor_status", "state", "Состояние редактора: активный проект, открытые проекты, режим, язык, выбранный узел, публикация.", {}],
  ["project_list", "project.list", "Список проектов в локальном хранилище редактора.", {}],
  ["project_open", "project.open", "Открыть существующий проект в редакторе.", { id: { type: "string", description: "id проекта" } }, ["id"]],
  ["project_close", "project.close", "Закрыть вкладку проекта в редакторе (данные сохраняются).", { id: { type: "string" } }],
  ["project_create", "project.create", "Создать проект и открыть его для редактирования.", {
    title: { type: "string" }, template: { type: "string", enum: ["blank", "case"] }, originLang: { type: "string" }
  }],
  ["project_get", "project.get", "Получить JSON проекта целиком (по умолчанию активного).", { id: { type: "string", description: "id открытого проекта" } }],
  ["project_update", "project.update", "Изменить название или язык активного проекта.", { title: { type: "string" }, originLang: { type: "string" } }],
  ["project_set_mode", "project.mode", "Переключить проект как пользователь: редактирование или чтение.", {
    mode: { type: "string", enum: ["read", "edit"] }, id: { type: "string" }
  }, ["mode"]],
  ["project_check", "project.check", "Проверить проект: блокирующие замечания и предупреждения.", {}],
  ["project_save", "project.save", "Сохранить проект в локальном хранилище редактора сейчас (не в файл).", {}],
  ["project_publish", "project.publish", "Опубликовать проект как дело на сайте (только онлайн-редактор с входом в админку).", { id: { type: "string" } }],
  ["project_export", "__project_export", "Сохранить готовый файл проекта на компьютер по пути path. Формат unk — обычный проект, legacy — .zip для сайта. Можно вызывать сколько угодно раз; путь можно не указывать — файл ляжет в текущую папку MCP-процесса.", {
    path: { type: "string", description: "Куда сохранить файл или папку; относительный путь считается от cwd MCP-процесса" },
    format: { type: "string", enum: ["unk", "legacy"] },
    id: { type: "string", description: "id открытого проекта; по умолчанию активный" }
  }],
  ["project_import", "__project_import", "Импортировать .unk или старый .zip/.unk с компьютера в редактор и открыть проект.", {
    path: { type: "string", description: "Путь к локальному файлу .unk/.zip" }
  }, ["path"]],
  ["ui_select", "ui.select", "Показать в редакторе указанный узел: лист, раздел, особый лист, проект (его id) или journal.", { id: { type: "string" } }, ["id"]],
  ["ui_set_language", "ui.setLanguage", "Переключить язык интерфейса редактора как пользователь.", {
    lang: { type: "string", enum: ["ru", "en", "de", "es", "pt", "fr", "ja", "zh", "ar", "tr"] }
  }, ["lang"]],
  ["section_add", "section.add", "Добавить раздел в активный проект.", {
    kind: { type: "string", enum: ["book", "photo", "audio", "video", "documents", "tray"] }, title: { type: "string" }
  }, ["kind"]],
  ["section_rename", "section.rename", "Переименовать раздел.", { id: { type: "string" }, title: { type: "string" } }, ["id", "title"]],
  ["section_move", "section.move", "Переместить раздел: before/after другого раздела или inside корня проекта (targetId = id проекта).", {
    id: { type: "string" }, targetId: { type: "string" }, position: { type: "string", enum: ["before", "after", "inside"] }
  }, ["id", "targetId", "position"]],
  ["section_remove", "section.remove", "Удалить раздел из проекта (Undo доступен).", { id: { type: "string" } }, ["id"]],
  ["sheet_add", "sheet.add", "Добавить лист в книгу или в корень проекта.", {
    sectionId: { type: "string", description: "id книги; без него лист добавляется в корень" }, title: { type: "string" }, text: { type: "string" }
  }],
  ["sheet_rename", "sheet.rename", "Переименовать лист.", { sheetId: { type: "string" }, title: { type: "string" } }, ["sheetId", "title"]],
  ["sheet_move", "sheet.move", "Переместить лист: before/after листа, inside книги или корня проекта.", {
    sheetId: { type: "string" }, targetId: { type: "string" }, position: { type: "string", enum: ["before", "after", "inside"] }
  }, ["sheetId", "targetId", "position"]],
  ["sheet_remove", "sheet.remove", "Удалить лист из проекта (Undo доступен).", { sheetId: { type: "string" } }, ["sheetId"]],
  ["sheet_set_text", "sheet.set_text", "Заменить текст на листе (первый текстовый блок или указанный blockId).", {
    sheetId: { type: "string" }, text: { type: "string" }, blockId: { type: "string" }
  }, ["sheetId", "text"]],
  ["sheet_add_link", "sheet.add_link", "Добавить ссылку на лист.", {
    sheetId: { type: "string" }, title: { type: "string" }, url: { type: "string" }
  }, ["sheetId", "url"]],
  ["link_update", "link.update", "Изменить название или URL ссылки листа.", {
    sheetId: { type: "string" }, linkId: { type: "string" }, title: { type: "string" }, url: { type: "string" }
  }, ["sheetId", "linkId"]],
  ["link_remove", "link.remove", "Удалить ссылку листа.", { sheetId: { type: "string" }, linkId: { type: "string" } }, ["sheetId", "linkId"]],
  ["block_add_text", "block.addText", "Добавить текстовый блок на лист (в конец или на позицию index). Единственный инструмент для добавления текста; старый API-алиас sheet.add_text_block поддерживается.", {
    sheetId: { type: "string" }, text: { type: "string" }, index: { type: "integer" }
  }, ["sheetId"]],
  ["block_add_images", "block.addImages", "Добавить блок картинок. items — до двух фото из «Фотоматериалов» с подписями; можно создать пустой блок.", {
    sheetId: { type: "string" }, items: itemSchema, layout: { type: "string", enum: ["single", "pair"] }, index: { type: "integer" }
  }, ["sheetId"]],
  ["block_add_image", "block.addImage", "Добавить фото из «Фотоматериалов» в блок картинок; без blockId создаст новый блок. В блоке максимум два фото.", {
    sheetId: { type: "string" }, fileId: { type: "string" }, blockId: { type: "string" }, caption: { type: "string" }, layout: { type: "string", enum: ["single", "pair"] }
  }, ["sheetId", "fileId"]],
  ["block_update", "block.update", "Изменить блок: text для текста; для картинок — layout и/или items (полный набор фото и подписей).", {
    sheetId: { type: "string" }, blockId: { type: "string" }, text: { type: "string" },
    layout: { type: "string", enum: ["single", "pair"] }, items: itemSchema
  }, ["sheetId", "blockId"]],
  ["block_move", "block.move", "Переместить блок: direction up/down или index.", {
    sheetId: { type: "string" }, blockId: { type: "string" }, direction: { type: "string", enum: ["up", "down"] }, index: { type: "integer" }
  }, ["sheetId", "blockId"]],
  ["block_remove", "block.remove", "Удалить блок с листа (Undo доступен).", { sheetId: { type: "string" }, blockId: { type: "string" } }, ["sheetId", "blockId"]],
  ["block_set_caption", "block.setCaption", "Изменить подпись к фото в блоке картинок (по index или fileId).", {
    sheetId: { type: "string" }, blockId: { type: "string" }, caption: { type: "string" }, index: { type: "integer" }, fileId: { type: "string" }
  }, ["sheetId", "blockId", "caption"]],
  ["special_update", "special.update", "Заполнить «Автор» или «Общие данные». Поля data — объект с нужными полями.", {
    kind: { type: "string", enum: ["author", "general"] },
    data: { type: "object", additionalProperties: true }
  }, ["kind", "data"]],
  ["sheet_set_translation", "sheet.setTranslation", "Сохранить перевод листа: title, blocks{blockId:text}, captions{\"blockId:index\":text}, links{linkId:{title,url}}. Без replace поля дополняются.", {
    sheetId: { type: "string" }, lang: { type: "string" }, translation: { type: "object", additionalProperties: true }, replace: { type: "boolean" }
  }, ["sheetId", "lang", "translation"]],
  ["sheet_translate", "sheet.translate", "Перевести незаполненные (или все при overwrite) поля листа через сервис перевода и сохранить перевод.", {
    sheetId: { type: "string" }, lang: { type: "string" }, overwrite: { type: "boolean" }
  }, ["sheetId", "lang"]],
  ["general_set_translation", "general.setTranslation", "Сохранить перевод «Общих данных»: title, excerpt, body, consequences, source, place. Без replace поля дополняются.", {
    lang: { type: "string" }, translation: { type: "object", additionalProperties: true }, replace: { type: "boolean" }
  }, ["lang", "translation"]],
  ["general_translate", "general.translate", "Перевести незаполненные (или все при overwrite) поля «Общих данных» и сохранить перевод.", {
    lang: { type: "string" }, overwrite: { type: "boolean" }
  }, ["lang"]],
  ["file_list", "file.list", "Список файлов проекта: id, имя, mime, размер, раздел, варианты фото.", { id: { type: "string" } }],
  ["file_add", "__file_add", "Загрузить локальный файл с компьютера в раздел проекта. Для фото редактор сам сделает адаптивные версии; неподдерживаемый формат вернёт ошибку.", {
    sectionId: { type: "string", description: "id раздела из project_get" }, path: { type: "string", description: "Путь к файлу на этом компьютере" }
  }, ["sectionId", "path"]],
  ["file_remove", "file.remove", "Удалить файл из проекта и из блоков картинок (Undo возвращает; физический файл в хранилище остаётся).", {
    fileId: { type: "string" }
  }, ["fileId"]],
  ["history_undo", "history.undo", "Отменить последнее действие в активном проекте.", {}],
  ["history_redo", "history.redo", "Повторить отменённое действие.", {}],
  ["editor_call", "__call", "Вызвать любую операцию API редактора напрямую (для новых/редких действий): op + args.", {
    op: { type: "string" }, args: { type: "object", additionalProperties: true }
  }, ["op"]]
];

const toolMap = new Map();
const toolList = tools.map(([name, op, description, properties, required]) => {
  toolMap.set(name, op);
  const inputSchema = {
    type: "object",
    properties: Object.assign({}, properties, {
      editorId: {
        type: "string",
        description: "id вкладки редактора (из списка в ошибке 409 или из CLI editors). По умолчанию UNK_EDITOR_ID, иначе единственная открытая вкладка."
      }
    }),
    additionalProperties: false
  };
  if (required) inputSchema.required = required;
  return { name, description, inputSchema };
});

function write(value) {
  process.stdout.write(JSON.stringify(value) + "\n");
}

async function bridge(op, args, editorId) {
  return client.callOperation(op, args || {}, { client: clientName, editorId });
}

async function callSpecial(marker, args, editorId) {
  if (marker === "__call") {
    const op = String(args.op || "");
    if (!op) throw new Error("Нужно имя операции op.");
    return bridge(op, args.args && typeof args.args === "object" ? args.args : {}, editorId);
  }
  if (marker === "__file_add") {
    const staged = await client.stageLocalFile(args.path);
    try {
      return await bridge("file.add", {
        sectionId: args.sectionId, stagedId: staged.id, name: staged.name, mime: staged.mime
      }, editorId);
    } finally {
      await client.discardStage(staged.id);
    }
  }
  if (marker === "__project_import") {
    const staged = await client.stageLocalFile(args.path);
    try {
      return await bridge("project.import", { stagedId: staged.id, name: staged.name, mime: staged.mime }, editorId);
    } finally {
      await client.discardStage(staged.id);
    }
  }
  if (marker === "__project_export") {
    return client.projectExport(args || {}, { editorId, client: clientName });
  }
  throw new Error("Неизвестный обработчик инструмента: " + marker);
}

async function handle(message) {
  const method = message.method;
  const id = message.id;
  if (method === "notifications/initialized" || method === "notifications/cancelled") return;
  if (method === "initialize") {
    const params = message.params || {};
    if (params.protocolVersion) protocolVersion = params.protocolVersion;
    if (params.clientInfo && params.clientInfo.name) clientName = params.clientInfo.name;
    write({
      jsonrpc: "2.0", id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "unk-editor", version: editorVersion },
        instructions: "Редактор UNK должен быть открыт (обычная или онлайн-вкладка) и подключён к локальному мосту tools/editor-bridge.js. Агент получает полный набор действий пользователя: проекты, дерево, блоки, ссылки, переводы, файлы, импорт/экспорт, публикацию. Если открыто несколько вкладок, передайте editorId в аргументах инструмента; без него вернётся ошибка со списком вкладок. Файлы с компьютера загружайте через file_add(path), готовый проект сохраняйте через project_export(path) — путь может быть любым локальным, файл можно перезаписывать сколько угодно раз. Команды применяются сразу и попадают в журнал как AI · имя клиента."
      }
    });
    return;
  }
  if (method === "ping") { write({ jsonrpc: "2.0", id, result: {} }); return; }
  if (method === "tools/list") { write({ jsonrpc: "2.0", id, result: { tools: toolList } }); return; }
  if (method === "resources/list") { write({ jsonrpc: "2.0", id, result: { resources: [] } }); return; }
  if (method === "prompts/list") { write({ jsonrpc: "2.0", id, result: { prompts: [] } }); return; }
  if (method === "tools/call") {
    const params = message.params || {};
    const name = String(params.name || "");
    const marker = toolMap.get(name);
    if (!marker) {
      write({ jsonrpc: "2.0", id, error: { code: -32602, message: "Неизвестный инструмент: " + name } });
      return;
    }
    try {
      const args = Object.assign({}, params.arguments || {});
      const editorId = args.editorId ? String(args.editorId).trim() : undefined;
      delete args.editorId;
      const result = marker.startsWith("__") ? await callSpecial(marker, args, editorId) : await bridge(marker, args, editorId);
      write({ jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] } });
    } catch (err) {
      write({ jsonrpc: "2.0", id, result: { isError: true, content: [{ type: "text", text: "Ошибка: " + (err.message || String(err)) }] } });
    }
    return;
  }
  if (id != null) write({ jsonrpc: "2.0", id, error: { code: -32601, message: "Метод не поддерживается: " + method } });
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const text = line.trim();
  if (!text) return;
  let message;
  try { message = JSON.parse(text); } catch (err) {
    process.stderr.write("editor-mcp: некорректный JSON\n");
    return;
  }
  Promise.resolve(handle(message)).catch((err) => {
    if (message && message.id != null) {
      write({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: String(err && err.message || err) } });
    }
  });
});
rl.on("close", () => process.exit(0));
