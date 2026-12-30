"use strict";

/**
 * Сборка macOS-оболочки из исходников комплекта.
 *
 * Создаёт START-EDITOR.app в корне и обновляет app/launchers/mac/START-EDITOR.command.
 * Права POSIX (chmod) применяются только на macOS/Linux. Обычный ZIP из
 * Проводника Windows может их потерять; команда chmod описана в
 * корневом README.txt.
 *
 * Запуск: node tools/launcher/build-mac-bundle.js
 */

const fs = require("node:fs");
const path = require("node:path");

const APP = path.resolve(__dirname, "..", "..");
const KIT_ROOT = path.resolve(APP, "..");
const SOURCE = path.join(__dirname, "mac");
const BUNDLE = path.join(KIT_ROOT, "START-EDITOR.app");
const CONTENTS = path.join(BUNDLE, "Contents");
const MACOS = path.join(CONTENTS, "MacOS");
const RESOURCES = path.join(CONTENTS, "Resources");
const COMMAND = path.join(APP, "launchers", "mac", "START-EDITOR.command");
const NODE_DIRS = ["mac-arm64", "mac-x64"];

function writeLf(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, String(text).replace(/\r\n/g, "\n"), "utf8");
}

function makeExecutable(file, mode) {
  try { fs.chmodSync(file, mode); } catch (err) { /* Windows не хранит POSIX-права */ }
}

for (const dir of NODE_DIRS) {
  const node = path.join(APP, "runtime", dir, "node");
  if (!fs.existsSync(node)) throw new Error("Не найден macOS-рантайм: " + node);
  makeExecutable(node, 0o755);
}

fs.mkdirSync(MACOS, { recursive: true });
fs.mkdirSync(RESOURCES, { recursive: true });

writeLf(path.join(CONTENTS, "Info.plist"), fs.readFileSync(path.join(SOURCE, "Info.plist"), "utf8"));
writeLf(path.join(CONTENTS, "PkgInfo"), "APPL????");
writeLf(path.join(MACOS, "START-EDITOR"), fs.readFileSync(path.join(SOURCE, "start-app.sh"), "utf8"));
writeLf(COMMAND, fs.readFileSync(COMMAND, "utf8"));

const icon = path.join(APP, "site", "assets", "favicon.icns");
if (!fs.existsSync(icon)) throw new Error("Не найдена иконка: " + icon);
fs.copyFileSync(icon, path.join(RESOURCES, "favicon.icns"));

makeExecutable(path.join(MACOS, "START-EDITOR"), 0o755);
makeExecutable(COMMAND, 0o755);

console.log("macOS-оболочка: " + path.relative(KIT_ROOT, BUNDLE));
console.log("Терминальный запуск: " + path.relative(KIT_ROOT, COMMAND));
