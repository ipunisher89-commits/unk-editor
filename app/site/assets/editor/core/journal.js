(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const U = NS.util;

  const LIMIT = 500;

  function add(project, who, action, detail) {
    project.log = Array.isArray(project.log) ? project.log : [];
    project.log.push({
      at: U.now(),
      who: String(who || ""),
      action: String(action || ""),
      detail: String(detail || "")
    });
    if (project.log.length > LIMIT) {
      project.log.splice(0, project.log.length - LIMIT);
    }
  }

  function entries(project) {
    return Array.isArray(project && project.log) ? project.log.slice() : [];
  }

  NS.journal = { LIMIT, add, entries };
})(typeof window !== "undefined" ? window : globalThis);
