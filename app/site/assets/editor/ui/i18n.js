(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const data = NS.i18nData || {};
  let current = "ru";

  function t(text, vars) {
    if (typeof text !== "string" || !text) return text;
    const key = text.trim();
    if (!key) return text;
    const leading = (text.match(/^\s*/) || [""])[0];
    const trailing = (text.match(/\s*$/) || [""])[0];
    // Ключ словаря всегда хранится без окружающих пробелов. Раньше при
    // текущем русском или отсутствующем переводе сюда попадал исходный text
    // вместе с уже отрезанными leading/trailing, и пробелы по краям удваивались
    // («Листов:  2»). Возвращаем именно key, а пробелы добавляем один раз.
    const dict = data[current];
    const translated = current === "ru" || !dict || dict[key] == null ? key : dict[key];
    const result = leading + translated + trailing;
    if (!vars || typeof vars !== "object") return result;
    return result.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
    );
  }

  function setLang(code) {
    const next = code && (code === "ru" || data[code]) ? code : "ru";
    current = next;
    if (global.document) {
      global.document.documentElement.lang = next;
      global.document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
    }
  }

  NS.i18n = {
    t,
    setLang,
    lang: () => current,
    available: ["ru", ...Object.keys(data)]
  };
})(typeof window !== "undefined" ? window : globalThis);
