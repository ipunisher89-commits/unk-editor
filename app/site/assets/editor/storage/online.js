(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const M = NS.model;

  async function request(url, options) {
    const opts = Object.assign({ credentials: "same-origin" }, options || {});
    const headers = Object.assign({}, opts.headers || {});
    if (opts.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";
    opts.headers = headers;

    const res = await global.fetch(url, opts);
    let data = null;
    try {
      data = await res.json();
    } catch (err) {
      data = null;
    }

    if (res.status === 401) {
      const err = new Error(L("Требуется вход в админку"));
      err.code = "unauthorized";
      throw err;
    }
    if (!res.ok) {
      const err = new Error((data && data.error) || (L("Ошибка сервера: ") + res.status));
      err.code = (data && data.code) || String(res.status);
      throw err;
    }
    return data;
  }

  const online = {
    async list() {
      const data = await request("/api/admin/projects");
      return Array.isArray(data && data.projects) ? data.projects : [];
    },

    async get(id) {
      const data = await request("/api/admin/project?id=" + encodeURIComponent(id));
      if (!data || !data.project) {
        const err = new Error(L("Проект не найден"));
        err.code = "notFound";
        throw err;
      }
      return M.normalizeProject(data.project);
    },

    async create(project) {
      const data = await request("/api/admin/project", {
        method: "POST",
        body: JSON.stringify({ action: "create", project })
      });
      if (!data || !data.project) throw new Error(L("Сервер не вернул проект"));
      return M.normalizeProject(data.project);
    },

    async save(project) {
      const data = await request("/api/admin/project", {
        method: "POST",
        body: JSON.stringify({ action: "save", project })
      });
      if (!data || !data.project) throw new Error(L("Сервер не вернул проект"));
      return M.normalizeProject(data.project);
    },

    async remove(id) {
      const data = await request("/api/admin/project", {
        method: "POST",
        body: JSON.stringify({ action: "delete", id })
      });
      return { id, removed: true, response: data };
    },

    async putFile(projectId, blob, name, mime) {
      const url = "/api/admin/editor/upload?project=" + encodeURIComponent(projectId);
      let res;
      try {
        res = await global.fetch(url, {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": mime || "application/octet-stream",
            "X-File-Name": encodeURIComponent(String(name || "file"))
          },
          body: blob
        });
      } catch (err) {
        throw new Error(L("Не удалось загрузить файл"));
      }
      let data = null;
      try {
        data = await res.json();
      } catch (err) {
        data = null;
      }
      if (res.status === 401) {
        const err = new Error(L("Требуется вход в админку"));
        err.code = "unauthorized";
        throw err;
      }
      if (!res.ok || !data || !data.file) {
        throw new Error((data && data.error) || (L("Ошибка загрузки файла: ") + res.status));
      }
      return data.file;
    },

    async fileUrl(projectId, fileId) {
      return "/api/admin/editor/file?project=" + encodeURIComponent(projectId) +
        "&id=" + encodeURIComponent(fileId);
    }
  };

  NS.storage = NS.storage || {};
  NS.storage.online = online;
})(typeof window !== "undefined" ? window : globalThis);
