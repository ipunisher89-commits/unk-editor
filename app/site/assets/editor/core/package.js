(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const M = NS.model;
  const U = NS.util;
  const Z = NS.zip;

  const FORMAT = "unk-project";
  const VERSION = 1;
  const encoder = new global.TextEncoder();
  const decoder = new global.TextDecoder("utf-8");

  function sheetPages(sheet) {
    if (!sheet) return [];
    if (typeof M.sheetPages === "function") return M.sheetPages(sheet) || [];
    // Запасной путь до интеграции модели с document-листами.
    if (Array.isArray(sheet.pages)) return sheet.pages;
    return sheet.protocol && Array.isArray(sheet.protocol.pages) ? sheet.protocol.pages : [];
  }

  function fileRefs(project) {
    const refs = new Map();

    function add(id, meta) {
      if (typeof id !== "string" || !id) return;
      const current = refs.get(id);
      if (!current) {
        refs.set(id, {
          id,
          name: meta && meta.name ? String(meta.name) : "",
          mime: meta && meta.mime ? String(meta.mime) : "",
          size: meta && meta.size ? Number(meta.size) || 0 : 0
        });
        return;
      }
      if (meta) {
        if (!current.name && meta.name) current.name = String(meta.name);
        if (!current.mime && meta.mime) current.mime = String(meta.mime);
        if (!current.size && meta.size) current.size = Number(meta.size) || 0;
      }
    }

    function sheetFiles(sheet) {
      for (const block of (sheet.blocks || [])) {
        if (block.type !== "images") continue;
        for (const item of (block.items || [])) add(item.fileId, null);
      }
      if (sheet.bio && sheet.bio.portraitFileId) add(sheet.bio.portraitFileId, null);
      for (const page of sheetPages(sheet)) {
        if (page && page.scanFileId) add(page.scanFileId, null);
      }
    }

    for (const node of (project.nodes || [])) {
      if (node.type === "section") {
        for (const file of (node.files || [])) {
          add(file.id, file);
          if (file.displayId) add(file.displayId, null);
          for (const variant of (file.variants || [])) {
            add(variant.id, {
              name: "",
              mime: variant.mime || "",
              size: variant.size || 0
            });
          }
        }
        for (const child of (node.children || [])) sheetFiles(child);
      } else if (node.type === "sheet") {
        sheetFiles(node);
      }
    }

    return refs;
  }

  function remapFileIds(project, map) {
    const mapped = (id) => (id && map[id] ? map[id] : id);

    function sheetFiles(sheet) {
      for (const block of (sheet.blocks || [])) {
        if (block.type !== "images") continue;
        for (const item of (block.items || [])) item.fileId = mapped(item.fileId);
      }
      if (sheet.bio && sheet.bio.portraitFileId) sheet.bio.portraitFileId = mapped(sheet.bio.portraitFileId);
      for (const page of sheetPages(sheet)) {
        if (page && page.scanFileId) page.scanFileId = mapped(page.scanFileId);
      }
    }

    for (const node of (project.nodes || [])) {
      if (node.type === "section") {
        for (const file of (node.files || [])) {
          file.id = mapped(file.id);
          if (file.displayId) file.displayId = mapped(file.displayId);
          for (const variant of (file.variants || [])) {
            variant.id = mapped(variant.id);
          }
        }
        for (const child of (node.children || [])) sheetFiles(child);
      } else if (node.type === "sheet") {
        sheetFiles(node);
      }
    }
  }

  function safeId(id) {
    return /^[A-Za-z0-9._-]+$/.test(String(id || ""));
  }

  function packProject(project, files) {
    const list = files || [];
    const manifest = list.map((file) => {
      if (!safeId(file.id)) throw new Error(L("Недопустимый идентификатор файла: ") + file.id);
      return {
        id: file.id,
        name: String(file.name || L("Файл")),
        mime: String(file.mime || ""),
        size: Number(file.size) || (file.data ? file.data.length : 0)
      };
    });
    const entries = [
      {
        name: "project.json",
        data: encoder.encode(JSON.stringify({
          format: FORMAT,
          version: VERSION,
          savedAt: U.now(),
          project
        }, null, 2))
      },
      {
        name: "files.json",
        data: encoder.encode(JSON.stringify({ format: FORMAT, version: VERSION, files: manifest }, null, 2))
      }
    ];
    for (const file of list) {
      entries.push({ name: "files/" + file.id, data: file.data || new Uint8Array(0) });
    }
    return Z.makeZip(entries);
  }

  async function unpackProject(bytes) {
    const entries = await Z.readZip(bytes);
    if (!entries.has("project.json")) {
      /* @site-only:begin */
      if (entries.has("case.json") && NS.legacy) return NS.legacy.fromEntries(entries);
      /* @site-only:end */
      const err = new Error(L("В архиве нет project.json — это не .unk редактора."));
      err.code = "notProject";
      throw err;
    }

    let root;
    try {
      root = JSON.parse(decoder.decode(entries.get("project.json")));
    } catch (err) {
      const no = new Error(L("В project.json внутри архива повреждён JSON."));
      no.code = "badProject";
      throw no;
    }
    if (!root || root.format !== FORMAT || Number(root.version) !== VERSION || !root.project) {
      const err = new Error(L("Неизвестная версия .unk."));
      err.code = "badVersion";
      throw err;
    }

    let manifest = [];
    if (entries.has("files.json")) {
      try {
        const raw = JSON.parse(decoder.decode(entries.get("files.json")));
        if (raw && Array.isArray(raw.files)) manifest = raw.files;
      } catch (err) {
        /* ниже проверим по ссылкам */
      }
    }

    const project = M.normalizeProject(root.project);
    const refs = fileRefs(project);
    const files = [];

    for (const meta of manifest) {
      if (!meta || !safeId(meta.id)) continue;
      const data = entries.get("files/" + meta.id);
      if (!data) continue;
      files.push({
        id: meta.id,
        name: String(meta.name || L("Файл")),
        mime: String(meta.mime || ""),
        size: Number(meta.size) || data.length,
        data
      });
    }

    const found = new Set(files.map((file) => file.id));
    for (const ref of refs.values()) {
      if (!found.has(ref.id)) {
        const err = new Error(L("В архиве не хватает файла: ") + (ref.name || ref.id));
        err.code = "missingFile";
        throw err;
      }
    }

    return { project, files };
  }

  async function readStoredFile(storage, project, ref) {
    const url = await storage.fileUrl(project.id, ref.id);
    const res = await global.fetch(url, { credentials: "same-origin" });
    if (!res.ok) {
      const err = new Error(L("Не удалось прочитать файл «") + (ref.name || ref.id) + "»");
      err.code = "fileFetch";
      throw err;
    }
    const blob = await res.blob();
    const data = new Uint8Array(await blob.arrayBuffer());
    const replyType = String(res.headers.get("content-type") || "").split(";")[0].trim();
    return {
      id: ref.id,
      name: ref.name || ("file-" + ref.id.slice(0, 8)),
      mime: ref.mime || replyType || blob.type || "application/octet-stream",
      size: data.length,
      data
    };
  }

  async function exportProject(project, storage) {
    const refs = fileRefs(project);
    const files = [];
    for (const ref of refs.values()) {
      files.push(await readStoredFile(storage, project, ref));
    }
    return {
      bytes: packProject(M.normalizeProject(project), files),
      files: files.map((file) => ({ id: file.id, name: file.name, mime: file.mime, size: file.size }))
    };
  }

  /* @site-only:begin */
  async function exportLegacyProject(project, storage) {
    const normal = M.normalizeProject(project);
    const seen = new Set();
    const refs = [];
    for (const node of (normal.nodes || [])) {
      if (node.type !== "section") continue;
      for (const file of (node.files || [])) {
        if (seen.has(file.id)) continue;
        seen.add(file.id);
        refs.push(file);
      }
    }
    const files = [];
    for (const file of refs) {
      files.push(await readStoredFile(storage, normal, {
        id: file.id,
        name: file.name,
        mime: file.mime,
        size: file.size
      }));
    }
    const entries = NS.legacy.toEntries(normal, files);
    return { bytes: Z.makeZip(entries) };
  }
  /* @site-only:end */

  async function importUnpackedProject(unpacked, storage, options) {
    const opts = options || {};
    const replaceId = opts.projectId ? String(opts.projectId) : "";
    const project = M.normalizeProject(unpacked.project);
    if (replaceId) {
      project.id = replaceId;
      project.rev = Number.isFinite(Number(opts.rev)) ? Number(opts.rev) : 0;
      project.createdAt = opts.createdAt || project.createdAt || null;
      project.updatedAt = opts.updatedAt || project.updatedAt || null;
    } else {
      project.id = U.uid("prj");
      project.rev = 0;
      project.createdAt = null;
      project.updatedAt = null;
    }

    const created = replaceId ? project : await storage.create(project);
    const map = {};
    for (const file of unpacked.files) {
      const blob = new global.Blob([file.data], { type: file.mime || "application/octet-stream" });
      const saved = await storage.putFile(
        created.id,
        blob,
        file.name || L("Файл"),
        file.mime || blob.type || "application/octet-stream",
        replaceId && opts.preserveFileIds ? file.id : ""
      );
      map[file.id] = saved.id;
    }
    remapFileIds(created, map);
    return storage.save(created);
  }

  async function importProject(bytes, storage, options) {
    const unpacked = await unpackProject(bytes);
    return importUnpackedProject(unpacked, storage, options);
  }

  NS.package = {
    FORMAT,
    VERSION,
    fileRefs,
    remapFileIds,
    packProject,
    unpackProject,
    importUnpackedProject,
    exportProject,
    /* @site-only:begin */
    exportLegacyProject,
    /* @site-only:end */
    importProject
  };
})(typeof window !== "undefined" ? window : globalThis);
