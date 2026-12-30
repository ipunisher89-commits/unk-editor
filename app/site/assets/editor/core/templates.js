(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const M = NS.model;

  const list = [
    {
      id: "blank",
      get name() { return L("Пустой проект"); },
      get description() { return L("Чистый документ: структуру создаёшь сам."); },
      icon: "sheet",
      get defaultTitle() { return L("Новый проект"); }
    },
    {
      id: "case",
      get name() { return L("Дело"); },
      get description() { return L("Готовый каркас: паспорт, книги и материалы."); },
      icon: "project-c",
      get defaultTitle() { return L("Новое дело"); }
    }
  ];

  function apply(project, templateId) {
    if (!project || templateId !== "case") return project;
    if (Array.isArray(project.nodes) && project.nodes.length) return project;
    project.nodes = project.nodes || [];
    M.addSpecial(project, "author");
    M.addSpecial(project, "general");
    const book = M.addSection(project, "book", L("Книга 1"));
    M.addSheet(project, book.id, L("Лист 1"));
    M.addStorageSection(project, "photo");
    M.addStorageSection(project, "audio");
    M.addStorageSection(project, "video");
    M.addStorageSection(project, "documents");
    return project;
  }

  NS.templates = {
    list,
    apply,
    get(id) {
      return list.find((t) => t.id === id) || null;
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
