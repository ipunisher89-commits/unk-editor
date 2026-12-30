(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };

  const util = {
    uid(prefix) {
      const p = prefix || "id";
      const c = global.crypto;
      if (c && typeof c.randomUUID === "function") return p + "_" + c.randomUUID();
      return p + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 10);
    },

    now() {
      return new Date().toISOString();
    },

    escapeHtml(value) {
      return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[ch]));
    },

    clone(value) {
      return JSON.parse(JSON.stringify(value));
    },

    formatSize(bytes) {
      const n = Math.max(0, Number(bytes) || 0);
      if (n < 1024) return n + L(" Б");
      if (n < 1024 * 1024) return Math.round(n / 1024) + L(" КБ");
      return (n / (1024 * 1024)).toFixed(1).replace(".", ",") + L(" МБ");
    }
  };

  NS.util = util;
})(typeof window !== "undefined" ? window : globalThis);
