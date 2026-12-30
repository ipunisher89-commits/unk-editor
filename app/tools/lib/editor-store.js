"use strict";

/**
 * Где офлайн-редактор хранит проекты и временные файлы.
 *
 * Проекты пользователя не должны попадать в папку программы: иначе они
 * уезжают вместе с архивом редактора и раздувают комплект. Данные лежат
 * в личном профиле пользователя, временные файлы — в системном каталоге
 * временных файлов.
 */

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

function editorDataDir(options) {
  const env = options && options.env ? options.env : process.env;
  const platform = options && options.platform ? options.platform : process.platform;
  if (platform === "win32") {
    const base = String(env.LOCALAPPDATA || "").trim() || path.join(os.homedir(), "AppData", "Local");
    return path.join(base, "UNK", "Editor", "editor-offline");
  }
  if (platform === "darwin") {
    return path.join(os.homedir(), "Library", "Application Support", "UNK", "Editor", "editor-offline");
  }
  const base = String(env.XDG_DATA_HOME || "").trim() || path.join(os.homedir(), ".local", "share");
  return path.join(base, "UNK", "Editor", "editor-offline");
}

function editorStageDir(port) {
  return path.join(os.tmpdir(), "unk-editor", "stage", String(port || 4318));
}

/**
 * Переносит проекты старой версии из app/data/editor-offline в профиль.
 * Ничего не перезаписывает: если целевая папка уже существует, миграция
 * пропускается. При ошибке исходные данные остаются на месте.
 */
function migrateLegacyStore(legacy, target) {
  const source = path.resolve(legacy);
  const dest = path.resolve(target);
  if (source === dest) return { migrated: false, reason: "same" };
  if (!fs.existsSync(source)) return { migrated: false, reason: "no-legacy" };
  if (fs.existsSync(dest)) return { migrated: false, reason: "target-exists" };
  let method = "rename";
  try {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    try {
      fs.renameSync(source, dest);
    } catch (renameErr) {
      method = "copy";
      const staging = dest + ".migrating-" + process.pid;
      try { fs.rmSync(staging, { recursive: true, force: true }); } catch (cleanupErr) { /* ignore */ }
      try {
        fs.cpSync(source, staging, { recursive: true, preserveTimestamps: true, errorOnExist: true, force: false });
        fs.renameSync(staging, dest);
      } catch (copyErr) {
        try { fs.rmSync(staging, { recursive: true, force: true }); } catch (cleanupErr) { /* ignore */ }
        throw copyErr;
      }
      try {
        fs.rmSync(source, { recursive: true, force: true });
      } catch (removeErr) {
        return { migrated: true, method, sourceCleanup: false, warning: removeErr.message || String(removeErr) };
      }
    }
  } catch (err) {
    return { migrated: false, reason: "error", error: err.message || String(err) };
  }
  // Убираем опустевшую папку app/data, если в ней больше ничего нет.
  try { fs.rmdirSync(path.dirname(source)); } catch (err) { /* папки нет или в ней есть другие файлы */ }
  return { migrated: true, method, sourceCleanup: true };
}

module.exports = { editorDataDir, editorStageDir, migrateLegacyStore };
