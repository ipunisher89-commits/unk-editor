(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const M = NS.model;
  const U = NS.util;

  const DB_NAME = "unk-editor-projects";
  const STORE = "projects";
  const FILES_STORE = "files";
  const DB_VERSION = 2;
  const LS_KEY = "unk-editor-projects-v1";
  const LS_FILES_KEY = "unk-editor-files-v1";
  const PENDING_KEY = "unk-editor-remote-outbox";

  let backendPromise = null;
  const fileUrlCache = new Map();
  let remoteProbe = null;
  let remoteSyncPromise = null;

  function openIdb() {
    return new Promise((resolve) => {
      if (!global.indexedDB) return resolve(null);
      let req;
      try {
        req = global.indexedDB.open(DB_NAME, DB_VERSION);
      } catch (err) {
        return resolve(null);
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(FILES_STORE)) {
          db.createObjectStore(FILES_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    });
  }

  async function getBackend() {
    if (backendPromise) return backendPromise;
    backendPromise = (async () => {
      const db = await openIdb();
      if (db) return { kind: "idb", db };
      try {
        if (global.localStorage) {
          const test = LS_KEY + "__test";
          global.localStorage.setItem(test, "1");
          global.localStorage.removeItem(test);
          return { kind: "ls" };
        }
      } catch (err) {
        /* ниже — память */
      }
      return { kind: "mem", items: [], files: new Map() };
    })();
    return backendPromise;
  }

  function idbGetAll(db) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE, "readonly");
        const req = tx.objectStore(STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error || new Error("idb read"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function idbPut(db, project) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).put(project);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("idb write"));
        tx.onabort = () => reject(tx.error || new Error("idb abort"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function lsRead() {
    try {
      const raw = global.localStorage.getItem(LS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (err) {
      return [];
    }
  }

  function lsWrite(items) {
    global.localStorage.setItem(LS_KEY, JSON.stringify(items));
  }

  function lsFilesRead() {
    try {
      const raw = global.localStorage.getItem(LS_FILES_KEY);
      const map = raw ? JSON.parse(raw) : {};
      return map && typeof map === "object" && !Array.isArray(map) ? map : {};
    } catch (err) {
      return {};
    }
  }

  function lsFilesWrite(map) {
    global.localStorage.setItem(LS_FILES_KEY, JSON.stringify(map));
  }

  function idbFilePut(db, record) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(FILES_STORE, "readwrite");
        tx.objectStore(FILES_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("idb file write"));
        tx.onabort = () => reject(tx.error || new Error("idb file abort"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function idbFileGet(db, id) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(FILES_STORE, "readonly");
        const req = tx.objectStore(FILES_STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error("idb file read"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function idbDelete(db, store, id) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(store, "readwrite");
        tx.objectStore(store).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("idb delete"));
        tx.onabort = () => reject(tx.error || new Error("idb delete abort"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function idbDeleteProjectFiles(db, projectId) {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(FILES_STORE, "readwrite");
        const req = tx.objectStore(FILES_STORE).openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return;
          const row = cursor.value;
          if (row && row.projectId === projectId) cursor.delete();
          cursor.continue();
        };
        req.onerror = () => reject(req.error || new Error("idb file cursor"));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("idb files delete"));
        tx.onabort = () => reject(tx.error || new Error("idb files delete abort"));
      } catch (err) {
        reject(err);
      }
    });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new global.FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("file read"));
      reader.readAsDataURL(blob);
    });
  }

  async function readAll() {
    const backend = await getBackend();
    if (backend.kind === "idb") return idbGetAll(backend.db);
    if (backend.kind === "ls") return lsRead();
    return backend.items.slice();
  }

  async function writeProject(project) {
    const backend = await getBackend();
    if (backend.kind === "idb") return idbPut(backend.db, project);
    if (backend.kind === "ls") {
      const all = lsRead();
      const i = all.findIndex((p) => p.id === project.id);
      if (i >= 0) all[i] = project;
      else all.push(project);
      return lsWrite(all);
    }
    const i = backend.items.findIndex((p) => p.id === project.id);
    if (i >= 0) backend.items[i] = project;
    else backend.items.push(project);
  }

  function summary(p) {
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

  function pendingIds() {
    try {
      const value = JSON.parse(global.localStorage.getItem(PENDING_KEY) || "[]");
      return Array.isArray(value) ? value.filter((id) => typeof id === "string") : [];
    } catch (err) {
      return [];
    }
  }

  function writePending(ids) {
    try { global.localStorage.setItem(PENDING_KEY, JSON.stringify(Array.from(new Set(ids)))); } catch (err) { /* ignore */ }
  }

  function markPending(id) {
    if (!id) return;
    const ids = pendingIds();
    if (!ids.includes(id)) {
      ids.push(id);
      writePending(ids);
    }
  }

  function clearPending(id) {
    writePending(pendingIds().filter((item) => item !== id));
  }

  function remoteInfo() {
    const now = Date.now();
    if (remoteProbe && now - remoteProbe.at < 3000) return remoteProbe.promise;
    let base = null;
    const injected = global.UNK_EDITOR_OFFLINE_BRIDGE;
    if (typeof injected === "string" && injected) base = injected.replace(/\/+$/, "");
    const promise = (async () => {
      if (!base || typeof global.fetch !== "function") return null;
      try {
        const res = await global.fetch(base + "/health", { cache: "no-store", credentials: "same-origin" });
        if (!res.ok) return null;
        const data = await res.json();
        return data && data.ok ? { base } : null;
      } catch (err) {
        return null;
      }
    })();
    remoteProbe = { at: now, promise };
    return promise;
  }

  async function remoteJson(info, pathname, options) {
    const opts = Object.assign({ cache: "no-store", credentials: "same-origin" }, options || {});
    const res = await global.fetch(info.base + pathname, opts);
    let data = null;
    try { data = await res.json(); } catch (err) { data = null; }
    if (!res.ok) {
      const err = new Error((data && data.error) || (L("Ошибка сервера: ") + res.status));
      err.code = (data && data.code) || String(res.status);
      throw err;
    }
    return data;
  }

  async function localFile(id) {
    const backend = await getBackend();
    if (backend.kind === "idb") {
      const row = await idbFileGet(backend.db, id);
      return row && row.blob ? { blob: row.blob, name: row.name || "file", mime: row.mime || "" } : null;
    }
    if (backend.kind === "ls") {
      const row = lsFilesRead()[id];
      if (!row || !row.dataUrl) return null;
      const blob = await (await global.fetch(row.dataUrl)).blob();
      return { blob, name: row.name || "file", mime: row.mime || "" };
    }
    const row = backend.files.get(id);
    return row && row.blob ? { blob: row.blob, name: row.name || "file", mime: row.mime || "" } : null;
  }

  function projectFileIds(project) {
    const ids = [];
    for (const node of (project.nodes || [])) {
      for (const file of (node.files || [])) {
        if (!file) continue;
        if (file.id) ids.push(file.id);
        if (file.displayId) ids.push(file.displayId);
        for (const variant of (file.variants || [])) if (variant && variant.id) ids.push(variant.id);
      }
    }
    return Array.from(new Set(ids));
  }

  async function uploadLocalFile(info, projectId, id) {
    const record = await localFile(id);
    if (!record) return;
    const res = await global.fetch(info.base + "/api/offline/upload?project=" + encodeURIComponent(projectId), {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": record.mime || "application/octet-stream",
        "X-File-Id": id,
        "X-File-Name": encodeURIComponent(record.name || "file")
      },
      body: record.blob
    });
    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch (err) { data = null; }
      throw new Error((data && data.error) || (L("Ошибка сервера: ") + res.status));
    }
  }

  async function syncLocalToRemote(info) {
    if (remoteSyncPromise) return remoteSyncPromise;
    remoteSyncPromise = (async () => {
      try {
        const localAll = await readAll();
        if (!localAll.length) return;
        const remoteData = await remoteJson(info, "/api/offline/projects");
        const remote = new Map((remoteData.projects || []).map((item) => [item.id, item]));
        const pending = new Set(pendingIds());
        for (const raw of localAll) {
          const project = M.normalizeProject(raw);
          if (!/^[A-Za-z0-9_-]{6,80}$/.test(project.id)) continue;
          const old = remote.get(project.id);
          const localTime = Date.parse(project.updatedAt || 0) || 0;
          const remoteTime = Date.parse(old && old.updatedAt || 0) || 0;
          const needsUpload = !old || pending.has(project.id) || localTime > remoteTime;
          if (!needsUpload) continue;
          let saved = null;
          if (old) {
            saved = await remoteJson(info, "/api/offline/project", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "save", project: raw, expectedRev: Number(old.rev) || 0 })
            });
          } else {
            try {
              saved = await remoteJson(info, "/api/offline/project", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "create", project: raw })
              });
            } catch (err) {
              if (!err || err.code !== "exists") throw err;
              saved = await remoteJson(info, "/api/offline/project", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "save", project: raw, expectedRev: Number(old.rev) || 0 })
              });
            }
          }
          if (!saved || !saved.project) throw new Error(L("Сервер не вернул проект"));
          for (const fileId of projectFileIds(project)) await uploadLocalFile(info, project.id, fileId);
          clearPending(project.id);
        }
      } catch (err) {
        console.warn("UNK remote sync:", err && err.message || err);
      } finally {
        remoteSyncPromise = null;
      }
    })();
    return remoteSyncPromise;
  }

  const localStore = {
    async list() {
      const all = await readAll();
      return all.map(summary).sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    },

    async get(id) {
      const all = await readAll();
      const found = all.find((p) => p.id === id);
      if (!found) {
        const err = new Error(L("Проект не найден"));
        err.code = "notFound";
        throw err;
      }
      return M.normalizeProject(found);
    },

    async create(project) {
      const p = M.normalizeProject(project);
      const now = U.now();
      p.rev = 1;
      p.createdAt = now;
      p.updatedAt = now;
      await writeProject(p);
      markPending(p.id);
      return p;
    },

    async save(project) {
      const p = M.normalizeProject(project);
      const all = await readAll();
      const old = all.find((x) => x.id === p.id);
      const now = U.now();
      p.rev = old ? (Number(old.rev) || 0) + 1 : 1;
      p.createdAt = (old && old.createdAt) || p.createdAt || now;
      p.updatedAt = now;
      await writeProject(p);
      markPending(p.id);
      return p;
    },

    async remove(id) {
      const backend = await getBackend();
      let removed = false;
      if (backend.kind === "idb") {
        const all = await idbGetAll(backend.db);
        removed = all.some((project) => project.id === id);
        await idbDelete(backend.db, STORE, id);
        await idbDeleteProjectFiles(backend.db, id);
      } else if (backend.kind === "ls") {
        const all = lsRead();
        removed = all.some((project) => project.id === id);
        lsWrite(all.filter((project) => project.id !== id));
        const files = lsFilesRead();
        const nextFiles = {};
        for (const [fileId, row] of Object.entries(files)) {
          if (!row || row.projectId !== id) nextFiles[fileId] = row;
        }
        lsFilesWrite(nextFiles);
      } else {
        removed = backend.items.some((project) => project.id === id);
        backend.items = backend.items.filter((project) => project.id !== id);
        for (const [fileId, row] of [...backend.files.entries()]) {
          if (row && row.projectId === id) backend.files.delete(fileId);
        }
      }
      clearPending(id);
      return { id, removed };
    },

    async putFile(projectId, blob, name, mime, preferredId) {
      const id = preferredId || U.uid("file");
      const record = {
        id,
        projectId,
        name: String(name || L("Файл")),
        mime: String(mime || ""),
        size: Number(blob && blob.size) || 0
      };
      const backend = await getBackend();
      if (backend.kind === "idb") {
        await idbFilePut(backend.db, Object.assign({}, record, { blob }));
      } else if (backend.kind === "ls") {
        const dataUrl = await blobToDataUrl(blob);
        const map = lsFilesRead();
        map[id] = Object.assign({}, record, { dataUrl });
        lsFilesWrite(map);
      } else {
        backend.files.set(id, Object.assign({}, record, { blob }));
      }
      markPending(projectId);
      return { id, name: record.name, mime: record.mime, size: record.size };
    },

    forgetFileUrl(fileId) {
      const url = fileUrlCache.get(fileId);
      if (!url) return;
      fileUrlCache.delete(fileId);
      if (String(url).startsWith("blob:") && typeof global.URL.revokeObjectURL === "function") {
        global.URL.revokeObjectURL(url);
      }
    },

    async fileUrl(projectId, fileId) {
      if (fileUrlCache.has(fileId)) return fileUrlCache.get(fileId);
      const backend = await getBackend();
      if (backend.kind === "idb") {
        const row = await idbFileGet(backend.db, fileId);
        if (!row || !row.blob) throw new Error(L("Файл не найден"));
        const url = global.URL.createObjectURL(row.blob);
        fileUrlCache.set(fileId, url);
        return url;
      }
      if (backend.kind === "ls") {
        const map = lsFilesRead();
        const row = map[fileId];
        if (!row || !row.dataUrl) throw new Error(L("Файл не найден"));
        return row.dataUrl;
      }
      const row = backend.files.get(fileId);
      if (!row || !row.blob) throw new Error(L("Файл не найден"));
      const url = global.URL.createObjectURL(row.blob);
      fileUrlCache.set(fileId, url);
      return url;
    }
  };

  const offline = {
    async list() {
      const info = await remoteInfo();
      if (!info) return localStore.list();
      await syncLocalToRemote(info);
      const data = await remoteJson(info, "/api/offline/projects");
      return Array.isArray(data && data.projects) ? data.projects : [];
    },

    async get(id) {
      const info = await remoteInfo();
      if (!info) return localStore.get(id);
      await syncLocalToRemote(info);
      const data = await remoteJson(info, "/api/offline/project?id=" + encodeURIComponent(id));
      if (!data || !data.project) {
        const err = new Error(L("Проект не найден"));
        err.code = "notFound";
        throw err;
      }
      return M.normalizeProject(data.project);
    },

    async create(project) {
      const info = await remoteInfo();
      if (!info) return localStore.create(project);
      const p = M.normalizeProject(project);
      const data = await remoteJson(info, "/api/offline/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", project: p })
      });
      if (!data || !data.project) throw new Error(L("Сервер не вернул проект"));
      return M.normalizeProject(data.project);
    },

    async save(project) {
      const info = await remoteInfo();
      if (!info) return localStore.save(project);
      const p = M.normalizeProject(project);
      const data = await remoteJson(info, "/api/offline/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          project: p,
          expectedRev: Number.isFinite(Number(p.rev)) ? Number(p.rev) : 0
        })
      });
      if (!data || !data.project) throw new Error(L("Сервер не вернул проект"));
      return M.normalizeProject(data.project);
    },

    async remove(id) {
      const info = await remoteInfo();
      if (!info) return localStore.remove(id);
      const data = await remoteJson(info, "/api/offline/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id })
      });
      // Удаляем и локальную копию, иначе следующий sync мог бы вернуть проект
      // на сервер. Ошибку локальной очистки не скрываем от пользователя.
      await localStore.remove(id);
      return data && data.removed === false ? { id, removed: false } : { id, removed: true };
    },

    async putFile(projectId, blob, name, mime, preferredId) {
      const info = await remoteInfo();
      if (!info) return localStore.putFile(projectId, blob, name, mime, preferredId);
      const id = preferredId || U.uid("file");
      const safeName = String(name || L("Файл"));
      const type = String(mime || "application/octet-stream");
      const res = await global.fetch(info.base + "/api/offline/upload?project=" + encodeURIComponent(projectId), {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": type,
          "X-File-Id": id,
          "X-File-Name": encodeURIComponent(safeName)
        },
        body: blob
      });
      let data = null;
      try { data = await res.json(); } catch (err) { data = null; }
      if (!res.ok || !data || !data.file) {
        throw new Error((data && data.error) || (L("Ошибка сервера: ") + res.status));
      }
      return data.file;
    },

    forgetFileUrl(fileId) {
      localStore.forgetFileUrl(fileId);
    },

    async fileUrl(projectId, fileId, name) {
      const info = await remoteInfo();
      if (info) {
        const readable = encodeURIComponent(String(name || "file"));
        return info.base + "/api/offline/file/" + readable + "?project=" + encodeURIComponent(projectId) +
          "&id=" + encodeURIComponent(fileId);
      }
      return localStore.fileUrl(projectId, fileId);
    }
  };

  NS.storage = NS.storage || {};
  NS.storage.offline = offline;
})(typeof window !== "undefined" ? window : globalThis);
