"use strict";

/**
 * Сборка редактора UNK из одной кодовой базы.
 *
 *   - онлайновая админская: site/admin/editor-v2.html (внешние /assets/editor/...)
 *   - публичная онлайн:    site/editor.html (внешние /assets/editor/..., без входа)
 *   - офлайн:     site/offline/unk-editor-1.0.html (всё внутри одного файла)
 *
 * Сайтовые блоки в исходниках помечены парой строк
 *   /* @site-only:begin *／ ... /* @site-only:end *／.
 * Они остаются в сайтовых оболочках и вырезаются из офлайн-сборки.
 * Онлайн-хранилище и старый экспорт .zip подключаются только в сайтовые оболочки.
 *
 * Запуск: node tools/build-editor.js
 */

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");
const SITE = path.join(ROOT, "site");
const EDITOR = path.join(SITE, "assets", "editor");

const SCRIPT_FILES = [
  "ui/i18n-data.js",
  "ui/i18n.js",
  "core/util.js",
  "core/model.js",
  "core/forms.js",
  "core/templates.js",
  "core/check.js",
  "core/zip.js",
  "core/legacy.js",
  "core/package.js",
  "core/history.js",
  "core/journal.js",
  "storage/offline.js",
  "storage/online.js",
  "ui/icons.js",
  "ui/flags.js",
  "ui/editor-faq.js",
  "ui/editor.js",
  "agent/client.js"
];

// Эти файлы относятся к сайтовой обвязке и не попадают в автономный HTML.
const OFFLINE_OMIT = new Set(["core/legacy.js", "storage/online.js"]);

// Строки, которые нужны только публикации, отправке на проверку и онлайн-хранилищу.
// В офлайн-сборке их нет ни в одном из языков интерфейса.
const SITE_ONLY_I18N_KEYS = new Set([
  "Без согласия дело можно собрать, но нельзя опубликовать.",
  "Будет создано дело на сайте UNK.",
  "Войти",
  "Машинный перевод. Проверьте текст перед публикацией.",
  "Не удалось опубликовать:",
  "Не удалось отправить: ",
  "Опубликовано",
  "Опубликовать",
  "Опубликовать проект на сайте?",
  "Открыть на сайте",
  "Отправить на проверку",
  "Отправить проект на проверку?",
  "Отправлено на проверку",
  "Отправка…",
  "Ошибка загрузки файла: ",
  "Проект будет отправлен на проверку редакции. Если всё в порядке, его опубликуют на сайте UNK.",
  "Проект опубликован",
  "Проект отправлен редакции. После проверки он появится на сайте.",
  "Публикация доступна только в онлайн-редакторе.",
  "Публикация…",
  "Скачать .zip для сайта",
  "Собираю .zip…",
  "Согласен на публикацию материалов и обработку данных",
  "Старый формат дела (case.json) для загрузки на сайт",
  "Требуется вход в админку",
  "Требуется вход в админку.",
  "Требуется вход в админку. ",
  "Файл для сайта сохранён.",
  "знаков. Проверьте результат перед публикацией.",
  "онлайн",
  "онлайн редактор",
  "Короткие ответы о папках, дереве, сохранении и переводах. Окно открывается кнопкой «?» в верхней панели или клавишей F1, закрывается по Esc. Это подсказка по интерфейсу, а не часть опубликованного дела."
]);

function stripSiteSections(text, target, sourceName) {
  const offline = target === "offline";
  const lines = text.split(/\r?\n/);
  const out = [];
  let inSite = false;
  for (const line of lines) {
    if (/^\s*\/\* @site-only:begin \*\/\s*$/.test(line)) {
      if (inSite) throw new Error("Вложенный сайтовый блок: " + sourceName);
      inSite = true;
      continue;
    }
    if (/^\s*\/\* @site-only:end \*\/\s*$/.test(line)) {
      if (!inSite) throw new Error("Лишний конец сайтового блока: " + sourceName);
      inSite = false;
      continue;
    }
    if (!inSite || !offline) out.push(line);
  }
  if (inSite) throw new Error("Не закрыт сайтовый блок: " + sourceName);
  return out.join("\n");
}

function readI18nData() {
  const file = path.join(EDITOR, "ui", "i18n-data.js");
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, "utf8"), sandbox, { filename: "ui/i18n-data.js" });
  return sandbox.UNKEditor && sandbox.UNKEditor.i18nData;
}

function offlineI18nSource() {
  const original = readI18nData();
  if (!original) throw new Error("В i18n-data.js не найден словарь.");
  const data = {};
  for (const [lang, dict] of Object.entries(original)) {
    const filtered = {};
    for (const [key, value] of Object.entries(dict)) {
      if (!SITE_ONLY_I18N_KEYS.has(key)) filtered[key] = value;
    }
    data[lang] = filtered;
  }
  return "(function (global) {\n" +
    '  "use strict";\n' +
    "  const NS = global.UNKEditor = global.UNKEditor || {};\n" +
    "  NS.i18nData = " + JSON.stringify(data, null, 2) + ";\n" +
    '})(typeof window !== "undefined" ? window : globalThis);\n';
}

function readScript(file, target) {
  if (target === "offline" && file === "ui/i18n-data.js") return offlineI18nSource();
  return stripSiteSections(fs.readFileSync(path.join(EDITOR, file), "utf8"), target, file);
}

const shell = fs.readFileSync(path.join(EDITOR, "shell.html"), "utf8");
const css = fs.readFileSync(path.join(EDITOR, "editor.css"), "utf8");
const fontsDir = path.join(SITE, "assets", "fonts");
const fontsCss = fs.readFileSync(path.join(fontsDir, "fonts.css"), "utf8");
const editorFontsCss = fontsCss.replace(/font-display:\s*optional;/g, "font-display: swap;");
const inlineFonts = editorFontsCss.replace(/url\('([^']+\.woff2)'\)/g, (match, file) =>
  "url(data:font/woff2;base64," + fs.readFileSync(path.join(fontsDir, file)).toString("base64") + ")"
);
const onlineFonts = "<style>\n" + editorFontsCss.replace(/url\('([^']+\.woff2)'\)/g,
  (match, file) => "url('/assets/fonts/" + file + "')") + "\n</style>";

const onlineHead = onlineFonts +
  '\n<link rel="stylesheet" href="/assets/editor/editor.css">' +
  '\n<link rel="stylesheet" href="/assets/editor/editor-site.css">';
const faviconSvg = fs.readFileSync(path.join(SITE, "assets", "favicon.svg"));
const onlineFavicon = '<link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">';
const offlineFavicon = '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,' + faviconSvg.toString("base64") + '">';

function externalScripts(mode) {
  return '<script>window.UNK_EDITOR_MODE = "' + mode + '";</script>\n' +
    SCRIPT_FILES.map((file) => '<script src="/assets/editor/' + file + '"></script>').join("\n");
}

const offlineHead = "<style>\n" + inlineFonts + "\n</style>\n<style>\n" + css + "\n</style>";
const offlineFiles = SCRIPT_FILES.filter((file) => !OFFLINE_OMIT.has(file));
const offlineScripts =
  '<script>window.UNK_EDITOR_MODE = "offline";</script>\n<script>\n' +
  offlineFiles.map((file) => readScript(file, "offline"))
    .join("\n\n").replace(/<\/script/gi, "<\\/script") +
  "\n</script>";

const siteTitle = "UNK — editor";
const siteMeta = [
  '<meta name="description" content="The UNK public online editor: create a case about an unexplained phenomenon, save a .unk file or submit it to the editors for review. No registration required.">',
  '<meta property="og:title" content="UNK — case editor">',
  '<meta property="og:description" content="Build a case in the UNK editor, save .unk or submit it to the editors for review.">'
].join("\n  ");
const offlineTitle = "UNK — офлайн-редактор";
const offlineMeta = '<meta name="description" content="UNK — офлайн-редактор дел: работает без интернета и сохраняет проекты в формате .unk.">';

function build(options) {
  return shell
    .replace("<!-- EDITOR_FAVICON -->", () => options.favicon)
    .replace("<!-- EDITOR_TITLE -->", () => options.title)
    .replace("<!-- EDITOR_META -->", () => options.meta)
    .replace("<!-- EDITOR_HEAD -->", () => options.head)
    .replace("<!-- EDITOR_SCRIPTS -->", () => options.scriptBlock);
}

function offlineAudit(html) {
  const text = html.replace(/data:[^"'\s)]+/g, "data:…");
  const forbidden = [
    ["маркер сайтового блока", /@site-only/],
    ["упоминание сайта", /сайт/i],
    ["публикация", /публик/i],
    ["отправка на проверку", /на проверку/i],
    ["онлайн-режим", /онлайн/i],
    ["онлайн-хранилище", /storage[\/.]online|\bonline\b|editor-submit/i],
    ["админка", /админ/i],
    ["публикация (код)", /publish/i],
    ["старый экспорт", /exportLegacyProject|case\.json|zip для сайта/i],
    ["серверный API", /\/api\/admin|\/api\/public\/editor-submit|editor-submit/i],
    ["сайтовый CSS", /editor-site\.css/i]
  ];
  const found = [];
  for (const [label, pattern] of forbidden) {
    const match = pattern.exec(text);
    if (match) found.push(label + ": «" + text.slice(Math.max(0, match.index - 40), match.index + 80).replace(/\s+/g, " ") + "»");
  }
  if (found.length) throw new Error("Офлайн-сборка содержит сайтовое:\n  " + found.join("\n  "));
  if (!html.includes('window.UNK_EDITOR_MODE = "offline"')) throw new Error("В офлайн-сборке не включён автономный режим.");
}

function siteAudit(html, mode) {
  const required = [
    'window.UNK_EDITOR_MODE = "' + mode + '"',
    "/assets/editor/editor-site.css",
    "/assets/editor/storage/online.js",
    "/assets/editor/core/legacy.js"
  ];
  const missing = required.filter((item) => !html.includes(item));
  if (html.includes("@site-only")) missing.push("маркеры сайтовых блоков");
  if (missing.length) throw new Error("Сайтовая оболочка не содержит: " + missing.join(", "));
}

const onlinePath = path.join(SITE, "admin", "editor-v2.html");
const publicPath = path.join(SITE, "editor.html");
const offlinePath = path.join(SITE, "offline", "unk-editor-1.0.html");

fs.mkdirSync(path.dirname(onlinePath), { recursive: true });
fs.mkdirSync(path.dirname(offlinePath), { recursive: true });

const onlineHtml = build({
  head: onlineHead, scriptBlock: externalScripts("online"), favicon: onlineFavicon,
  title: siteTitle, meta: siteMeta
});
const publicHtml = build({
  head: onlineHead, scriptBlock: externalScripts("public"), favicon: onlineFavicon,
  title: siteTitle, meta: siteMeta
});
const offlineHtml = build({
  head: offlineHead, scriptBlock: offlineScripts, favicon: offlineFavicon,
  title: offlineTitle, meta: offlineMeta
});

siteAudit(onlineHtml, "online");
siteAudit(publicHtml, "public");
offlineAudit(offlineHtml);

fs.writeFileSync(onlinePath, onlineHtml, "utf8");
fs.writeFileSync(publicPath, publicHtml, "utf8");
fs.writeFileSync(offlinePath, offlineHtml, "utf8");

const versionPath = path.join(ROOT, "VERSION.txt");
if (fs.existsSync(versionPath)) {
  let version = fs.readFileSync(versionPath, "utf8");
  version = version.replace(/^Built: .*$/m, "Built: " + new Date().toISOString());
  version = version.replace(/^Editor HTML bytes: \d+$/m, "Editor HTML bytes: " + fs.statSync(offlinePath).size);
  fs.writeFileSync(versionPath, version, "utf8");
}

const kb = (n) => (n / 1024).toFixed(1) + " КБ";
console.log("онлайн:  " + path.relative(ROOT, onlinePath));
console.log("публичный: " + path.relative(ROOT, publicPath));
console.log("офлайн:  " + path.relative(ROOT, offlinePath) + " · " + kb(fs.statSync(offlinePath).size));
