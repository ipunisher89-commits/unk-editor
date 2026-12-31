(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const M = NS.model;
  const T = NS.templates;
  const I = NS.icons;
  const U = NS.util;
  const H = NS.history;
  const J = NS.journal;
  const K = NS.package;
  const V = NS.check;

  let S = null;
  let treeDrag = null;
  let treePointer = null;
  let treeScrollFrame = 0;
  const UI_LANG_CODES = ["en", "es", "pt", "ru", "de", "fr", "ja", "zh", "ar", "tr"];
  const UI_LOCALE_TAGS = {
    en: "en-US", es: "es-ES", pt: "pt-PT", ru: "ru-RU", de: "de-DE",
    fr: "fr-FR", ja: "ja-JP", zh: "zh-CN", ar: "ar", tr: "tr-TR"
  };
  const BIO_TEXT_DEFS = [
    { key: "role", label: "Роль", multiline: false },
    { key: "birthDate", label: "Дата рождения", multiline: false },
    { key: "deathDate", label: "Дата смерти", multiline: false },
    { key: "birthPlace", label: "Место рождения", multiline: false },
    { key: "height", label: "Рост", multiline: false },
    { key: "status", label: "Статус", multiline: false },
    { key: "summary", label: "Коротко", multiline: true },
    { key: "earlyYears", label: "Ранние годы", multiline: true },
    { key: "involvement", label: "Участие в событии", multiline: true },
    { key: "laterLife", label: "Судьба", multiline: true },
    { key: "uncertain", label: "Неизвестное и спорное", multiline: true },
    { key: "portraitCaption", label: "Подпись к портрету", multiline: true }
  ];
  const BIO_STORY_KEYS = ["earlyYears", "involvement", "laterLife", "uncertain"];
  const DOCUMENT_META_FIELDS = [
    "key", "volume", "originLang", "docType", "subtype", "archivalRef", "dateText", "dateNormalized",
    "author", "institution", "source", "rights", "aliases", "aggregate", "notes"
  ];
  function currentUiLocale() {
    const code = S && S.uiLang || (NS.i18n && typeof NS.i18n.lang === "function" ? NS.i18n.lang() : "en");
    return UI_LOCALE_TAGS[code] || "en-US";
  }

  function formatBiographyDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
    if (!match) return String(value || "");
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return String(value || "");
    try {
      return new Intl.DateTimeFormat(currentUiLocale(), {
        day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
      }).format(date);
    } catch (err) {
      return String(day).padStart(2, "0") + "." + String(month).padStart(2, "0") + "." + year;
    }
  }

  function formatBiographyHeight(value) {
    const text = String(value || "").trim();
    return /^\d+(?:[.,]\d+)?$/.test(text) ? text.replace(".", ",") + " " + L("см") : text;
  }

  function formatParticipantDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
    return match ? match[3] + "." + match[2] + "." + match[1] : String(value || "");
  }

  function ageYearsText(age) {
    if (!age) return "";
    const number = age.min === age.max ? age.max : age.max;
    const mod10 = number % 10;
    const mod100 = number % 100;
    const unit = mod10 === 1 && mod100 !== 11 ? L("год")
      : (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20) ? L("года") : L("лет"));
    const years = age.min === age.max
      ? L("{n} {unit}", { n: age.max, unit })
      : L("{min}–{max} {unit}", { min: age.min, max: age.max, unit });
    return years;
  }

  function cardAgeText(card) {
    const data = card && typeof card === "object" ? card : {};
    const age = M.cardAge(data);
    if (!age) return "";
    const years = ageYearsText(age);
    const date = formatParticipantDate(data.firstInterrogationDate);
    let birth = "";
    if (data.birthDate) birth = L("род. {date}", { date: formatParticipantDate(data.birthDate) });
    else if (data.birthYear) birth = L("{year} г.р.", { year: data.birthYear });
    if (date && birth) return L("{age} на {date} ({birth})", { age: years, date, birth });
    if (date) return L("{age} на {date}", { age: years, date });
    if (birth) return L("{age} ({birth})", { age: years, birth });
    return years;
  }

  function biographyAgeText(bio) {
    return ageYearsText(M.biographyAgeAtDeath(bio));
  }

  function sheetPaneKicker(sheet, parentSection, fallback) {
    const parts = [L("Лист")];
    if (parentSection && parentSection.title) parts.push(displayTitle(parentSection.title));
    else if (fallback) parts.push(fallback);
    const id = participantId(sheet);
    if (id) parts.push("ID " + id);
    return parts.join(" · ");
  }

  /* ---------- мелкие помощники DOM ---------- */

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(cls, text, title) {
    const node = el("button", cls, text);
    node.type = "button";
    if (title) node.title = title;
    return node;
  }

  function participantData(sheet) {
    if (!sheet) return null;
    if (sheet.kind === "biography") return sheet.bio || {};
    if (sheet.kind === "card") return sheet.card || {};
    return null;
  }

  function isParticipantSheet(sheet) {
    return Boolean(sheet && (sheet.kind === "biography" || sheet.kind === "card"));
  }

  function participantCategory(sheet) {
    const data = participantData(sheet);
    const category = data && data.category;
    return M.BIO_CATEGORIES.includes(category) ? category : "";
  }

  function participantId(sheet) {
    return M.participantSheetIdCode(sheet);
  }

  function sheetIconName(sheet) {
    if (!sheet) return "sheet";
    if (sheet.kind === "biography") return "biography";
    if (sheet.kind === "card") return "card";
    if (sheet.kind === "protocol") return "protocol";
    if (sheet.kind === "document") return "document";
    return "sheet";
  }

  /* ---------- страницы протоколов и документов ---------- */

  // Ядро 1.4.0 предоставляет общие функции страниц; обёртки оставляют
  // редактор работоспособным и со старым ядром (протоколы).
  function sheetPagesForUi(sheet) {
    if (!sheet) return [];
    if (typeof M.sheetPages === "function") return M.sheetPages(sheet);
    if (sheet.kind === "document") return Array.isArray(sheet.pages) ? sheet.pages : [];
    return typeof M.protocolPages === "function" ? M.protocolPages(sheet) : [];
  }

  function pageIsMissing(page) {
    if (typeof M.pageMissing === "function") return M.pageMissing(page);
    return Boolean(page && page.missing === true);
  }

  function pageFormOf(page) {
    if (typeof M.pageForm === "function") return M.pageForm(page);
    return page && page.form && typeof page.form === "object" && page.form.templateId ? page.form : null;
  }

  function pageTextBlockOf(sheet, page) {
    if (typeof M.pageTextBlock === "function") return M.pageTextBlock(sheet, page);
    if (!sheet || !page || !page.blockId) return null;
    return (sheet.blocks || []).find((block) => block && block.type === "text" && block.id === page.blockId) || null;
  }

  function pageFieldBlockOf(sheet, page, fieldId) {
    if (typeof M.pageFieldBlock === "function") return M.pageFieldBlock(sheet, page, fieldId);
    const form = pageFormOf(page);
    const blockId = form && form.fields ? form.fields[fieldId] : "";
    if (!blockId) return null;
    return (sheet.blocks || []).find((block) => block && block.type === "text" && block.id === blockId) || null;
  }

  function sheetOriginLang(sheet, project) {
    if (typeof M.sheetOriginLang === "function") return M.sheetOriginLang(sheet, project);
    return project && M.hasLang(project.originLang) ? project.originLang : "ru";
  }

  function sheetReadTranslation(project, sheet) {
    const origin = sheetOriginLang(sheet, project);
    const language = M.hasLang(S.uiLang) ? S.uiLang : origin;
    const record = language !== origin && sheet.translations ? (sheet.translations[language] || {}) : {};
    return { origin, language, record: record && typeof record === "object" ? record : {} };
  }

  function translatedOr(original, translated) {
    const value = String(translated == null ? "" : translated);
    return value.trim() ? value : String(original == null ? "" : original);
  }

  function translatedLinkTitle(link, record) {
    const translated = record && record.links ? (record.links[link.id] || {}).title : "";
    return translatedOr(link && link.title, translated);
  }

  function participantToneClass(sheet) {
    const category = participantCategory(sheet);
    return category ? "participant-tone participant-tone--" + category : "";
  }

  function normalizeSearchText(value) {
    return String(value == null ? "" : value).toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  }

  function matchesSearchText(haystack, query) {
    const tokens = normalizeSearchText(query).split(" ").filter(Boolean);
    if (!tokens.length) return true;
    const text = normalizeSearchText(haystack);
    return tokens.every((token) => text.includes(token));
  }

  function participantSearchText(sheet) {
    if (!sheet) return "";
    const parts = [sheet.title || "", sheet.kind === "card" ? L("Карточка") : L("Биография")];
    const id = participantId(sheet);
    if (id) parts.push(id, "ID " + id);
    const data = participantData(sheet) || {};
    parts.push(data.status || "", data.position || "", data.role || "");
    if (sheet.kind === "card") {
      parts.push(cardAgeText(data), data.birthYear || "", data.birthDate || "", data.firstInterrogationDate || "");
    } else {
      parts.push(biographyAgeText(data));
    }
    return parts.join(" ");
  }

  function sheetSearchText(sheet) {
    const base = [sheet.title || "", bookSheetType(sheet)];
    if (isParticipantSheet(sheet)) return participantSearchText(sheet);
    return base.join(" ");
  }

  function sectionQuery(sectionId) {
    if (!S) return "";
    if (!S.sectionQueries) S.sectionQueries = new Map();
    return S.sectionQueries.get(sectionId) || "";
  }

  function setSectionQuery(sectionId, value) {
    if (!S) return;
    if (!S.sectionQueries) S.sectionQueries = new Map();
    if (String(value || "").trim()) S.sectionQueries.set(sectionId, String(value));
    else S.sectionQueries.delete(sectionId);
  }

  function sectionSearchInput(section, onChange) {
    const wrap = el("label", "section-search");
    const icon = el("span", "section-search__icon");
    icon.innerHTML = I.svg("search");
    const input = el("input", "section-search__input");
    input.type = "search";
    input.placeholder = L("Поиск по разделу…");
    input.setAttribute("aria-label", L("Поиск по разделу"));
    input.autocomplete = "off";
    input.value = sectionQuery(section.id);
    input.addEventListener("input", () => {
      setSectionQuery(section.id, input.value);
      if (onChange) onChange(input.value);
    });
    wrap.append(icon, input);
    return wrap;
  }

  function renderSearchEmpty() {
    return el("p", "pane-hint search-empty", L("Ничего не найдено по запросу."));
  }

  function searchCountLabel(shown, total, query, allLabel) {
    return String(query || "").trim()
      ? L("Найдено: {shown} из {total}", { shown, total })
      : allLabel;
  }

  function isFileStorageSection(node) {
    return Boolean(node && node.type === "section" && node.kind === "storage" && !M.sectionConfig(node).canSheets);
  }

  function iconNode(name, toneClass) {
    const span = el("span", "tree-ico" + (toneClass ? " " + toneClass : ""));
    span.innerHTML = I.svg(name);
    return span;
  }

  let defaultTitleLookup = null;
  function displayTitle(value) {
    if (typeof value !== "string" || !value) return value;
    const key = value.trim();
    if (!defaultTitleLookup) {
      defaultTitleLookup = new Map();
      const bases = ["Новое дело", "Новый проект", "Книга", "Книга 1", "Лист", "Лист 1", "Раздел", "Папка",
        "Участники", "Хранилище", "Фотоматериалы", "Аудиоматериалы", "Видеоматериалы", "Документы",
        "Сканы документов", "Лоток", "Автор", "Общие данные"];
      for (const base of bases) defaultTitleLookup.set(base, base);
      const data = NS.i18nData || {};
      for (const lang of Object.keys(data)) {
        for (const base of bases) {
          const translated = data[lang][base];
          if (typeof translated === "string" && translated.trim()) {
            defaultTitleLookup.set(translated.trim(), base);
          }
        }
      }
    }
    const direct = defaultTitleLookup.get(key);
    if (direct) return L(direct);
    const numbered = key.match(/^(.+?)\s+(\d+)$/);
    if (numbered) {
      const base = defaultTitleLookup.get(numbered[1].trim());
      if (base === "Книга" || base === "Лист" || base === "Раздел") return L(base) + " " + numbered[2];
    }
    return value;
  }

  function labelOf(value, fallback) {
    return displayTitle(value) || fallback;
  }

  function byId(id) {
    return document.getElementById(id);
  }

  function updateEditorFlag(code) {
    const flag = byId("uiLangFlag");
    const select = byId("uiLangSelect");
    if (!flag) return;
    const lang = code || (select && select.value) || S.uiLang || "ru";
    if (NS.flags) {
      flag.style.backgroundImage = 'url("data:image/svg+xml;utf8,' + encodeURIComponent(NS.flags.svg(lang)) + '")';
    }
    flag.title = String(lang).toUpperCase();
    if (select) {
      const height = select.getBoundingClientRect().height || 24;
      const flagHeight = Math.max(8, Math.round(height * 0.9));
      flag.style.height = flagHeight + "px";
      flag.style.width = Math.round(flagHeight * 1.5) + "px";
    }
  }

  function modalRoot() {
    let root = byId("modal-root");
    if (!root) {
      root = el("div");
      root.id = "modal-root";
      document.body.appendChild(root);
    }
    return root;
  }

  /* ---------- состояние и сохранение ---------- */

  function activeProject() {
    return S && S.activeId ? S.open.get(S.activeId) || null : null;
  }

  function isVersionLockedProject(project) {
    return Boolean(project && M.isProjectVersionLocked(project));
  }

  function effectiveProjectMode(project) {
    if (!project) return "read";
    if (isVersionLockedProject(project)) return "read";
    return S.modes.get(project.id) || "read";
  }

  function isReadOnly(project) {
    return !project || effectiveProjectMode(project) !== "edit";
  }

  /* @site-only:begin */
  // public — гость сайта: тот же редактор и локальное хранилище, но отправка на проверку.
  function isPublicEditor() {
    return Boolean(S && S.mode === "public");
  }

  function canPublishProject() {
    return Boolean(S && (S.mode === "online" || S.mode === "public"));
  }
  /* @site-only:end */

  /* ---------- файл проекта (.unk) ---------- */

  const fileAccess = {
    directory: typeof global.showDirectoryPicker === "function",
    file: typeof global.showSaveFilePicker === "function"
  };

  let handleDbPromise = null;
  function handleDb() {
    if (!global.indexedDB) return Promise.reject(new Error(L("IndexedDB недоступен.")));
    if (!handleDbPromise) {
      handleDbPromise = new Promise((resolve, reject) => {
        const request = global.indexedDB.open("unk-editor-handles", 1);
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains("handles")) request.result.createObjectStore("handles");
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error(L("Не удалось открыть хранилище.")));
      });
    }
    return handleDbPromise;
  }

  async function handleStoreGet(key) {
    const db = await handleDb();
    return new Promise((resolve, reject) => {
      const request = db.transaction("handles", "readonly").objectStore("handles").get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async function handleStoreSet(key, value) {
    const db = await handleDb();
    return new Promise((resolve, reject) => {
      const request = db.transaction("handles", "readwrite").objectStore("handles").put(value, key);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  function getFileTarget(projectId) {
    return S.fileTargets.get(projectId) || null;
  }

  function rememberFileTarget(projectId, target) {
    S.fileTargets.set(projectId, target);
    handleStoreSet("target:" + projectId, target).catch(() => {});
  }

  async function restoreFileTarget(projectId) {
    if (S.fileTargets.has(projectId)) return S.fileTargets.get(projectId);
    try {
      const saved = await handleStoreGet("target:" + projectId);
      if (saved) {
        S.fileTargets.set(projectId, saved);
        renderHeader();
        return saved;
      }
    } catch (err) {
      /* IndexedDB недоступен — останется только скачивание .unk. */
    }
    return null;
  }

  function targetLabel(target) {
    if (!target) return "";
    return target.fileName || target.fileHandle && target.fileHandle.name || target.dirHandle && target.dirHandle.name || "";
  }

  function setFileBusy(delta) {
    S.fileBusy = Math.max(0, (S.fileBusy || 0) + delta);
    document.body.classList.toggle("is-file-saving", S.fileBusy > 0);
  }

  async function permissionFor(handle) {
    if (!handle) return "denied";
    const options = { mode: "readwrite" };
    let state = "granted";
    if (typeof handle.queryPermission === "function") {
      state = await handle.queryPermission(options);
    }
    if (state !== "granted" && typeof handle.requestPermission === "function") {
      state = await handle.requestPermission(options);
    }
    return state;
  }

  async function writeBytesToHandle(handle, bytes) {
    if ((await permissionFor(handle)) !== "granted") {
      throw Object.assign(new Error(L("Нет разрешения на запись в выбранный файл.")), { name: "NotAllowedError" });
    }
    const writable = await handle.createWritable();
    try {
      await writable.write(bytes);
    } finally {
      await writable.close();
    }
  }

  async function saveProjectToFile(project, options) {
    const opts = options || {};
    if (!project) return null;
    let target = S.fileTargets.get(project.id) || null;

    if (!target || opts.choose) {
      if (fileAccess.file) {
        try {
          const handle = await global.showSaveFilePicker({
            suggestedName: exportFileName(project),
            types: [{ description: L("Проект UNK"), accept: { "application/zip": [".unk"] } }]
          });
          target = { fileHandle: handle, fileName: handle.name || exportFileName(project) };
          rememberFileTarget(project.id, target);
        } catch (err) {
          if (err && err.name === "AbortError") return null;
          throw err;
        }
      } else {
        const result = await K.exportProject(project, S.storage);
        downloadBytes(result.bytes, exportFileName(project));
        return { fallback: true, fileName: exportFileName(project) };
      }
    }

    setFileBusy(1);
    try {
      await flushSave(project);
      const result = await K.exportProject(project, S.storage);
      let handle = target.fileHandle || null;
      if (target.dirHandle) {
        if ((await permissionFor(target.dirHandle)) !== "granted") {
          throw Object.assign(new Error(L("Нет разрешения на запись в выбранный файл.")), { name: "NotAllowedError" });
        }
        handle = await target.dirHandle.getFileHandle(target.fileName || exportFileName(project), { create: true });
      }
      if (!handle) throw new Error(L("Не удалось выбрать файл для сохранения."));
      await writeBytesToHandle(handle, result.bytes);
      target.fileHandle = handle;
      target.fileName = handle.name || target.fileName;
      rememberFileTarget(project.id, target);
      addLog(project, L("сохранён файл проекта"), target.fileName || "");
      return { fileName: target.fileName };
    } finally {
      setFileBusy(-1);
      renderHeader();
    }
  }

  async function pickProjectDirectory() {
    if (!fileAccess.directory) return null;
    try {
      return await global.showDirectoryPicker({ id: "unk-editor-project", mode: "readwrite" });
    } catch (err) {
      if (err && err.name === "AbortError") return null;
      throw err;
    }
  }

  /* ---------- машинный перевод содержимого листа ---------- */

  function translationEndpoints() {
    const list = [];
    if (location.protocol === "http:" || location.protocol === "https:") list.push("/api/translate");
    return list;
  }

  function splitTranslationInput(text, limit) {
    const max = limit || 3600;
    if (text.length <= max) return { parts: [text], separators: [""] };
    const parts = [];
    const separators = [];
    let rest = text;
    while (rest.length > max) {
      let cut = -1;
      const paragraph = rest.lastIndexOf("\n\n", max - 2);
      if (paragraph >= max * 0.35) cut = paragraph + 2;
      if (cut < 0) {
        const slice = rest.slice(0, max);
        let sentenceEnd = -1;
        for (const match of slice.matchAll(/[.!?…](?:["»)]*)\s+/g)) {
          const end = (match.index || 0) + match[0].length;
          if (end <= max && end >= max * 0.35) sentenceEnd = end;
        }
        if (sentenceEnd >= 0) cut = sentenceEnd;
      }
      if (cut < 0) {
        const line = rest.lastIndexOf("\n", max - 1);
        if (line >= max * 0.35) cut = line + 1;
      }
      if (cut < 0) {
        const space = rest.lastIndexOf(" ", max - 1);
        if (space >= max * 0.35) cut = space + 1;
      }
      if (cut < 0) cut = max;
      let body = rest.slice(0, cut);
      const trailing = body.match(/\s+$/);
      let separator = "";
      if (trailing) {
        separator = trailing[0];
        body = body.slice(0, body.length - separator.length);
      }
      if (!body) {
        body = rest.slice(0, cut);
        separator = "";
      }
      parts.push(body);
      separators.push(separator);
      rest = rest.slice(cut);
    }
    parts.push(rest);
    separators.push("");
    return { parts, separators };
  }

  async function translateTextList(texts, lang, sourceLang) {
    const input = texts.map((text) => String(text == null ? "" : text));
    const jobs = [];
    const grouped = input.map(() => []);
    for (let i = 0; i < input.length; i++) {
      if (!input[i].trim()) continue;
      const split = splitTranslationInput(input[i]);
      split.parts.forEach((part, j) => {
        grouped[i].push(jobs.length);
        jobs.push({ text: part, separator: split.separators[j] || "" });
      });
    }
    if (!jobs.length) return new Array(input.length).fill("");
    let lastError = null;
    for (const endpoint of translationEndpoints()) {
      try {
        const local = new Array(jobs.length).fill("");
        for (let start = 0; start < jobs.length; start += 20) {
          const chunk = jobs.slice(start, start + 20);
          const response = await fetch(endpoint, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lang, sourceLang: sourceLang || "ru", texts: chunk.map((job) => job.text) })
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data.ok || !Array.isArray(data.translations)) {
            throw new Error(data.error || ("HTTP " + response.status));
          }
          if (data.translations.length !== chunk.length) throw new Error(L("Некорректный ответ сервиса перевода."));
          chunk.forEach((job, offset) => { local[start + offset] = String(data.translations[offset] || "") + job.separator; });
        }
        return grouped.map((indexes) => indexes.map((index) => local[index]).join(""));
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError || new Error(L("Сервис перевода недоступен."));
  }

  function sheetTranslationFields(sheet) {
    const fields = [{ key: "title", label: L("Заголовок листа"), value: sheet.title || "", multiline: false }];
    const protocolLabels = new Map();
    const formFieldLabels = new Map();
    const formFieldAuto = new Map();
    if (sheet.kind === "protocol" || sheet.kind === "document") {
      const uiLang = NS.i18n && typeof NS.i18n.lang === "function" ? NS.i18n.lang() : "ru";
      sheetPagesForUi(sheet).forEach((page, index) => {
        const form = pageFormOf(page);
        if (!form) {
          if (page.blockId) protocolLabels.set(page.blockId, index + 1);
          return;
        }
        const template = protocolFormTemplate(page);
        for (const [fieldId, blockId] of Object.entries(form.fields || {})) {
          const def = template && NS.forms ? NS.forms.fieldFor(template, fieldId) : null;
          const label = def ? NS.forms.fieldLabelFor(template, fieldId, uiLang) : fieldId;
          formFieldLabels.set(blockId, L("Страница") + " " + (index + 1) + " · " + label);
          formFieldAuto.set(blockId, !def || def.auto !== false);
        }
      });
    }
    if (sheet.kind === "biography") {
      const bio = sheet.bio || {};
      for (const def of BIO_TEXT_DEFS) {
        if (M.BIO_NONTRANSLATABLE_KEYS.includes(def.key)) continue;
        if (String(bio[def.key] || "").trim()) {
          fields.push({ key: "bio:" + def.key, label: L(def.label), value: bio[def.key] || "", multiline: def.multiline });
        }
      }
    }
    if (sheet.kind === "card") {
      const card = sheet.card || {};
      for (const [key, label, multiline] of [
        ["status", L("Статус в деле"), false],
        ["position", L("Должность"), false],
        ["role", L("Роль"), true]
      ]) {
        if (String(card[key] || "").trim()) {
          fields.push({ key: "card:" + key, label, value: card[key] || "", multiline });
        }
      }
    }
    for (const block of (sheet.blocks || [])) {
      if (block.type === "text") {
        if (String(block.text || "").trim()) {
          fields.push({
            key: "block:" + block.id,
            label: formFieldLabels.get(block.id) || (protocolLabels.has(block.id) ? L("Страница") + " " + protocolLabels.get(block.id) : L("Текст")),
            value: block.text || "",
            multiline: true,
            auto: formFieldAuto.has(block.id) ? formFieldAuto.get(block.id) : true
          });
        }
      } else if (block.type === "images") {
        (block.items || []).forEach((item, index) => {
          if (String(item.caption || "").trim()) {
            fields.push({ key: "caption:" + block.id + ":" + index, label: L("Подпись к фото"), value: item.caption || "", multiline: false });
          }
        });
      }
    }
    for (const link of (sheet.links || [])) {
      if (String(link.title || "").trim()) {
        fields.push({ key: "link:" + link.id, label: L("Название ссылки"), value: link.title || "", multiline: false });
      }
    }
    return fields;
  }

  function generalTranslationFields(node) {
    const data = node.data || {};
    const defs = [
      ["title", L("Заголовок"), false],
      ["excerpt", L("Анонс"), false],
      ["body", L("Текст «Общих данных»"), true],
      ["consequences", L("Последствия"), false],
      ["source", L("Источник"), false],
      ["place", L("Место"), false]
    ];
    return defs.filter(([key]) => String(data[key] || "").trim()).map(([key, label, multiline]) => ({
      key, label, value: String(data[key]), multiline
    }));
  }

  function projectTranslationItems(project) {
    const items = [];
    const projectOrigin = M.hasLang(project.originLang) ? project.originLang : "ru";
    const general = M.findSpecial(project, "general");
    if (general) items.push({ node: general, isGeneral: true, originLang: projectOrigin, fields: generalTranslationFields(general) });
    const sheets = [];
    for (const node of (project.nodes || [])) {
      if (node.type === "sheet") sheets.push(node);
      else if (node.type === "section") {
        for (const child of (node.children || [])) {
          if (child.type === "sheet") sheets.push(child);
        }
      }
    }
    for (const sheet of sheets) {
      const fields = sheetTranslationFields(sheet);
      if (fields.length) items.push({ node: sheet, isGeneral: false, originLang: sheetOriginLang(sheet, project), fields });
    }
    return items;
  }

  function storedTranslationValue(record, isGeneral, key) {
    const tr = record || {};
    if (isGeneral) return String(tr[key] || "");
    if (key === "title") return String(tr.title || "");
    if (key.startsWith("bio:")) return String((tr.bio || {})[key.slice(4)] || "");
    if (key.startsWith("card:")) return String((tr.card || {})[key.slice(5)] || "");
    if (key.startsWith("block:")) return String((tr.blocks || {})[key.slice(6)] || "");
    if (key.startsWith("caption:")) return String((tr.captions || {})[key.slice(8)] || "");
    if (key.startsWith("link:")) return String((((tr.links || {})[key.slice(5)] || {}).title) || "");
    return "";
  }

  function putTranslationValue(record, isGeneral, key, value) {
    const text = String(value == null ? "" : value);
    if (isGeneral) {
      record[key] = text;
      return;
    }
    if (key === "title") record.title = text;
    else if (key.startsWith("bio:")) record.bio[key.slice(4)] = text;
    else if (key.startsWith("card:")) record.card[key.slice(5)] = text;
    else if (key.startsWith("block:")) record.blocks[key.slice(6)] = text;
    else if (key.startsWith("caption:")) record.captions[key.slice(8)] = text;
    else if (key.startsWith("link:")) {
      const id = key.slice(5);
      record.links[id] = Object.assign({}, record.links[id] || {}, { title: text });
    }
  }

  function cloneTranslationRecord(node, lang, isGeneral) {
    const existing = node.translations && node.translations[lang];
    let record = {};
    try { record = existing ? JSON.parse(JSON.stringify(existing)) : {}; } catch (err) { record = {}; }
    if (!isGeneral) {
      record.title = typeof record.title === "string" ? record.title : "";
      for (const key of ["blocks", "captions", "bio", "card", "links"]) {
        if (!record[key] || typeof record[key] !== "object" || Array.isArray(record[key])) record[key] = {};
      }
    }
    return record;
  }

  function projectTranslationStats(project, lang) {
    const items = projectTranslationItems(project);
    let total = 0;
    let done = 0;
    let completeNodes = 0;
    let nodes = 0;
    for (const item of items) {
      if (item.originLang === lang) continue;
      nodes += 1;
      const record = item.node.translations && item.node.translations[lang];
      let nodeComplete = true;
      for (const field of item.fields) {
        total += 1;
        if (storedTranslationValue(record, item.isGeneral, field.key).trim()) done += 1;
        else nodeComplete = false;
      }
      if (nodeComplete) completeNodes += 1;
    }
    return {
      total, done, completeNodes, nodes,
      percent: total ? (done >= total ? 100 : Math.floor(done * 100 / total)) : 0,
      complete: total > 0 && done >= total
    };
  }

  function projectTranslationOverview(project) {
    const origin = M.hasLang(project.originLang) ? project.originLang : "ru";
    const originInfo = M.LANGS.find((item) => item.code === origin);
    const originRow = {
      code: origin,
      label: originInfo ? originInfo.label : origin,
      isOrigin: true,
      stats: { total: 0, done: 0, completeNodes: 0, nodes: 0, percent: 100, complete: true }
    };
    const rows = M.LANGS.filter((item) => item.code !== origin).map((item) => ({
      code: item.code,
      label: item.label,
      stats: projectTranslationStats(project, item.code)
    }));
    const total = rows.reduce((sum, row) => sum + row.stats.total, 0);
    const done = rows.reduce((sum, row) => sum + row.stats.done, 0);
    return { origin: originRow, rows, total, done, percent: total ? (done >= total ? 100 : Math.floor(done * 100 / total)) : 0 };
  }

  async function translateProjectLanguages(langs) {
    const project = activeProject();
    if (!project || isReadOnly(project) || S.translationRunning) return;
    const targets = (langs && langs.length ? langs : M.LANGS.map((item) => item.code))
      .filter((code) => M.hasLang(code));
    const items = projectTranslationItems(project);
    let pendingFields = 0;
    let pendingChars = 0;
    for (const lang of targets) {
      for (const item of items) {
        if (item.originLang === lang) continue;
        const record = item.node.translations && item.node.translations[lang];
        for (const field of item.fields) {
          if (field.auto === false) continue;
          if (!storedTranslationValue(record, item.isGeneral, field.key).trim()) {
            pendingFields += 1;
            pendingChars += field.value.length;
          }
        }
      }
    }
    if (!pendingFields) {
      let manualPending = false;
      for (const lang of targets) {
        for (const item of items) {
          if (item.originLang === lang) continue;
          const record = item.node.translations && item.node.translations[lang];
          if (item.fields.some((field) => field.auto === false &&
            !storedTranslationValue(record, item.isGeneral, field.key).trim())) {
            manualPending = true;
            break;
          }
        }
        if (manualPending) break;
      }
      global.alert(manualPending ? L("Остались поля для ручной транскрипции.") : L("Все переводы уже заполнены."));
      return;
    }
    const question = L("Запустить машинный перевод? Незаполненных полей: ") + pendingFields +
      L(". Объём текста: ") + pendingChars + L(" знаков. Проверьте результат.");
    if (!global.confirm(question)) return;
    S.translationRunning = true;
    recordUndo(project, null);
    renderPane();
    let failed = null;
    try {
      for (const lang of targets) {
        let translatedNodes = 0;
        for (const item of items) {
          if (item.originLang === lang) continue;
          const existing = item.node.translations && item.node.translations[lang];
          const pending = item.fields.filter((field) => field.auto !== false && !storedTranslationValue(existing, item.isGeneral, field.key).trim());
          if (!pending.length) continue;
          const status = byId("projectTranslationStatus");
          if (status) status.textContent = L("Перевожу…") + " " + M.langLabel(lang) + " · " + (item.node.title || "");
          try {
            const translated = await translateTextList(pending.map((field) => field.value), lang, item.originLang);
            const record = cloneTranslationRecord(item.node, lang, item.isGeneral);
            pending.forEach((field, index) => putTranslationValue(record, item.isGeneral, field.key, translated[index] || ""));
            record.engine = "machine";
            record.updatedAt = U.now();
            item.node.translations = item.node.translations || {};
            item.node.translations[lang] = record;
            translatedNodes += 1;
            markDirty(project);
            await flushSave(project);
          } catch (err) {
            failed = { lang, title: item.node.title || "", error: err };
            break;
          }
        }
        if (translatedNodes) addLog(project, L("сохранён перевод листа"), M.langLabel(lang) + " · " + L("весь проект"));
        if (failed) break;
      }
    } finally {
      S.translationRunning = false;
    }
    renderAll();
    if (failed) {
      global.alert(L("Не удалось перевести: ") + (failed.error && failed.error.message || failed.error));
    }
  }

  function openSheetTranslateModal(project, node) {
    const isGeneral = node.type === "special" && node.kind === "general";
    const sourceOrigin = isGeneral
      ? (M.hasLang(project.originLang) ? project.originLang : "ru")
      : sheetOriginLang(node, project);
    const targetLangs = M.LANGS.filter((lang) => lang.code !== sourceOrigin);
    if (!targetLangs.length) return;
    const sourceFields = isGeneral ? generalTranslationFields(node) : sheetTranslationFields(node);
    let lang = Object.keys(node.translations || {}).find((code) => targetLangs.some((item) => item.code === code)) || targetLangs[0].code;
    const drafts = new Map();

    const modal = el("div", "modal modal--wide translate-modal");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(el("h2", null, L("Перевод листа")), el("p", null, labelOf(isGeneral ? L("Общие данные") : node.title, L("Без названия"))));
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const controls = el("div", "modal-section translate-controls");
    const targetLabel = el("label", "translate-label");
    targetLabel.appendChild(el("span", null, L("Язык перевода")));
    const targetSelect = el("select");
    targetSelect.setAttribute("aria-label", L("Язык перевода"));
    targetLangs.forEach((item) => {
      const option = el("option", null, item.label);
      option.value = item.code;
      if (item.code === lang) option.selected = true;
      targetSelect.appendChild(option);
    });
    targetLabel.appendChild(targetSelect);
    controls.appendChild(targetLabel);
    modal.appendChild(controls);

    const fieldsBox = el("div", "translate-fields");
    const status = el("p", "translate-status", L("Выберите язык и переведите лист."));
    let currentFields = [];

    function draftFor(code) {
      return drafts.get(code) || (node.translations && node.translations[code]) || {};
    }
    function captureDraft() {
      const draft = drafts.get(lang) || Object.assign({}, draftFor(lang));
      for (const field of currentFields) draft[field.key] = field.input.value;
      drafts.set(lang, draft);
    }
    function renderFields() {
      fieldsBox.innerHTML = "";
      currentFields = [];
      const draft = draftFor(lang);
      if (!sourceFields.length) {
        fieldsBox.appendChild(el("p", "pane-hint", L("На листе нет текста для перевода.")));
        return;
      }
      for (const source of sourceFields) {
        const row = el("label", "translate-field");
        row.appendChild(el("span", "translate-field__label", source.label));
        const input = source.multiline ? el("textarea", "translate-field__input") : el("input", "translate-field__input");
        if (source.multiline) input.rows = 3;
        input.value = draft[source.key] == null ? "" : draft[source.key];
        row.appendChild(input);
        const original = el("details", "translate-original");
        if (source.value.length <= 280) original.open = true;
        const originalText = String(source.value);
        original.appendChild(el("summary", null, L("Оригинал") + " · " + originalText.length));
        original.appendChild(el("div", "translate-original__text", originalText));
        row.appendChild(original);
        fieldsBox.appendChild(row);
        currentFields.push({ key: source.key, source: source.value, input, auto: source.auto !== false });
      }
    }
    function refreshStatus() {
      const draft = draftFor(lang);
      status.textContent = draft.engine
        ? L("Перевод сохранён.") + (draft.engine === "machine" ? " " + L("Машинный перевод.") : "")
        : L("Выберите язык и переведите лист.");
    }
    renderFields();
    refreshStatus();

    const translationBody = el("div", "modal-section");
    translationBody.appendChild(fieldsBox);
    translationBody.appendChild(status);
    modal.appendChild(translationBody);

    const foot = el("div", "modal-foot");
    const autoBtn = button("btn", L("Перевести автоматически"));
    const saveBtn = button("btn btn--primary", L("Сохранить перевод"));
    foot.append(autoBtn, saveBtn);
    modal.appendChild(foot);
    showModal(modalOverlay(modal));

    targetSelect.addEventListener("change", () => {
      captureDraft();
      lang = targetSelect.value;
      renderFields();
      refreshStatus();
    });

    autoBtn.addEventListener("click", async () => {
      captureDraft();
      const draft = drafts.get(lang) || Object.assign({}, draftFor(lang));
      const pending = currentFields.filter((field) => field.auto && !String(field.input.value || "").trim());
      if (!pending.length) {
        const manual = currentFields.some((field) => !field.auto && !String(field.input.value || "").trim());
        status.textContent = manual
          ? L("Остались поля для ручной транскрипции.")
          : L("Все поля уже заполнены. Очистите поле, чтобы перевести его заново.");
        return;
      }
      autoBtn.disabled = true;
      status.textContent = L("Перевожу…");
      try {
        const translated = await translateTextList(pending.map((field) => field.source), lang, sourceOrigin);
        pending.forEach((field, index) => { field.input.value = translated[index] || ""; draft[field.key] = field.input.value; });
        draft.engine = "machine";
        draft.updatedAt = U.now();
        drafts.set(lang, draft);
        captureDraft();
        status.textContent = L("Перевод готов. Проверьте текст и нажмите «Сохранить перевод».");
      } catch (err) {
        status.textContent = L("Не удалось перевести: ") + (err && err.message || err);
      } finally {
        autoBtn.disabled = false;
      }
    });

    saveBtn.addEventListener("click", () => {
      captureDraft();
      const draft = drafts.get(lang) || {};
      let saved;
      if (isGeneral) {
        saved = { engine: draft.engine || "", updatedAt: draft.updatedAt || U.now() };
        for (const field of currentFields) saved[field.key] = String(field.input.value || "");
      } else {
        saved = {
          title: draft.title || "",
          blocks: {},
          captions: {},
          bio: {},
          card: {},
          links: {},
          engine: draft.engine || "",
          updatedAt: draft.updatedAt || U.now()
        };
        for (const field of currentFields) {
          const value = String(field.input.value || "");
          if (field.key === "title") saved.title = value;
          else if (field.key.startsWith("block:")) saved.blocks[field.key.slice(6)] = value;
          else if (field.key.startsWith("caption:")) saved.captions[field.key.slice(8)] = value;
          else if (field.key.startsWith("bio:")) saved.bio[field.key.slice(4)] = value;
          else if (field.key.startsWith("card:")) saved.card[field.key.slice(5)] = value;
          else if (field.key.startsWith("link:")) {
            const link = (node.links || []).find((item) => item.id === field.key.slice(5));
            saved.links[field.key.slice(5)] = { title: value, url: link ? link.url || "" : "" };
          }
        }
      }
      recordUndo(project, null);
      node.translations = node.translations || {};
      node.translations[lang] = saved;
      addLog(project, L("сохранён перевод листа"), M.langLabel(lang));
      markDirty(project);
      renderTree();
      renderPane();
      status.textContent = L("Перевод сохранён.");
    });
  }

  function toggleProjectMode() {
    const project = activeProject();
    if (!project) return;
    if (isVersionLockedProject(project)) {
      global.alert(L("Проект требует редактор версии ") + M.normalizeEditorVersion(project.minEditorVersion) + L(". Доступно только чтение."));
      return;
    }
    if (isReadOnly(project)) {
      S.modes.set(project.id, "edit");
    } else {
      saveActiveNow();
      S.modes.set(project.id, "read");
    }
    renderAll();
  }

  function getSaveState(project) {
    let st = S.save.get(project.id);
    if (!st) {
      st = { dirty: false, status: "saved", error: null, timer: 0, chain: Promise.resolve() };
      S.save.set(project.id, st);
    }
    return st;
  }

  function markDirty(project) {
    const st = getSaveState(project);
    st.dirty = true;
    st.status = "saving";
    st.error = null;
    project.updatedAt = U.now();
    if (st.timer) clearTimeout(st.timer);
    // Сохраняем после короткой паузы в редактировании, а не на каждый шаг.
    st.timer = setTimeout(() => {
      st.timer = 0;
      flushSave(project);
    }, 1200);
    renderHeader();
  }

  function flushSave(project) {
    const st = getSaveState(project);
    if (st.timer) {
      clearTimeout(st.timer);
      st.timer = 0;
    }
    if (!st.dirty) return st.chain;
    st.dirty = false;
    st.status = "saving";
    renderHeader();
    st.chain = st.chain.then(async () => {
      try {
        M.stampProjectVersion(project);
        const saved = await S.storage.save(project);
        if (saved) {
          project.rev = saved.rev != null ? saved.rev : project.rev;
          project.createdAt = project.createdAt || saved.createdAt;
          if (saved.updatedAt) project.updatedAt = saved.updatedAt;
        }
        st.error = null;
        st.conflictAlerted = false;
        st.status = st.dirty ? "saving" : "saved";
      } catch (err) {
        st.error = err;
        st.status = "error";
        st.dirty = true;
        if (err && err.code === "conflict" && !st.conflictAlerted) {
          st.conflictAlerted = true;
          try { global.alert(String(err.message || err)); } catch (alertErr) { /* ignore */ }
        }
      }
      renderHeader();
    });
    return st.chain;
  }

  function flushAllDirty() {
    if (!S) return;
    for (const project of S.open.values()) {
      const st = getSaveState(project);
      if (st.dirty) flushSave(project);
    }
  }

  function saveActiveNow() {
    const project = activeProject();
    if (!project) return;
    const st = getSaveState(project);
    if (st.dirty || st.timer) flushSave(project);
  }

  /* ---------- история действий ---------- */

  function recordUndo(project, key) {
    H.record(project, key);
    maybeLogFieldEdit(project, key);
  }

  const FIELD_LABELS = {
    get name() { return L("Ник или имя"); },
    get email() { return L("Почта"); },
    get phone() { return L("Телефон"); },
    get consent() { return L("Согласие"); },
    get title() { return L("Заголовок"); },
    get excerpt() { return L("Анонс"); },
    get body() { return L("Текст"); },
    get cat() { return L("Рубрика"); },
    get level() { return L("Значимость"); },
    get eventDate() { return L("Дата события"); },
    get place() { return L("Место"); },
    get lat() { return L("Широта"); },
    get lon() { return L("Долгота"); },
    get consequences() { return L("Последствия"); },
    get source() { return L("Источник"); },
    get role() { return L("Роль"); },
    get birthDate() { return L("Дата рождения"); },
    get deathDate() { return L("Дата смерти"); },
    get birthPlace() { return L("Место рождения"); },
    get height() { return L("Рост"); },
    get status() { return L("Статус"); },
    get position() { return L("Должность"); },
    get birthYear() { return L("Год рождения"); },
    get firstInterrogationDate() { return L("Дата первого допроса"); },
    get category() { return L("Категория"); },
    get summary() { return L("Коротко"); },
    get earlyYears() { return L("Ранние годы"); },
    get involvement() { return L("Участие в событии"); },
    get laterLife() { return L("Судьба"); },
    get uncertain() { return L("Неизвестное и спорное"); },
    get portraitCaption() { return L("Подпись к портрету"); }
  };

  function fieldLogAction(key) {
    if (!key) return null;
    if (key === "project:title") return L("изменено название проекта");
    if (/^section:[^:]+:title$/.test(key)) return L("изменено название раздела");
    if (/^sheet:[^:]+:title$/.test(key)) return L("изменён заголовок листа");
    if (/^sheet:[^:]+:block:[^:]+:text$/.test(key)) return L("изменён текст листа");
    if (/^sheet:[^:]+:block:[^:]+:img:\d+:caption$/.test(key)) return L("изменена подпись к фото");
    if (/^sheet:[^:]+:link:[^:]+:title$/.test(key)) return L("изменено название ссылки");
    if (/^sheet:[^:]+:link:[^:]+:url$/.test(key)) return L("изменён адрес ссылки");
    if (key.startsWith("bio:")) {
      const field = key.split(":").pop();
      return L("изменено поле биографии «") + (FIELD_LABELS[field] || L("биография")) + "»";
    }
    if (key.startsWith("card:")) {
      const field = key.split(":").pop();
      return L("изменено поле карточки «") + (FIELD_LABELS[field] || L("Карточка")) + "»";
    }
    if (key.startsWith("special:")) {
      const field = key.split(":").pop();
      return L("изменено поле «") + (FIELD_LABELS[field] || L("особого листа")) + "»";
    }
    return null;
  }

  function maybeLogFieldEdit(project, key) {
    const action = fieldLogAction(key);
    if (!action) return;
    let bucket = S.editLogAt.get(project.id);
    if (!bucket) {
      bucket = new Map();
      S.editLogAt.set(project.id, bucket);
    }
    const now = Date.now();
    if (now - (bucket.get(key) || 0) < 900) return;
    bucket.set(key, now);
    addLog(project, action, "");
  }

  function applyHistory(project, direction) {
    if (!H.apply(project, direction)) return;
    addLog(project, direction === "undo" ? L("отмена действия") : L("повтор действия"), "");
    markDirty(project);
    renderAll();
  }

  function undoActive() {
    const project = activeProject();
    if (!project || isReadOnly(project)) return;
    applyHistory(project, "undo");
  }

  function redoActive() {
    const project = activeProject();
    if (!project || isReadOnly(project)) return;
    applyHistory(project, "redo");
  }

  function addLog(project, action, detail) {
    J.add(project, S.who || L("локально"), action, detail);
  }

  function initWho() {
    S.who = L("локально");
    /* @site-only:begin */
    if (S.mode !== "online" || typeof global.fetch !== "function") return;
    S.who = L("онлайн");
    global.fetch("/api/admin/me", { credentials: "same-origin" })
      .then((res) => res.ok ? res.json() : null)
      .then((data) => {
        if (data && data.login) S.who = data.login;
      })
      .catch(() => {});
    /* @site-only:end */
  }

  /* ---------- файлы и фотографии ---------- */

  function fileUrlFor(projectId, fileId, name) {
    const key = projectId + ":" + fileId;
    if (S.fileUrlCache.has(key)) return Promise.resolve(S.fileUrlCache.get(key));
    return S.storage.fileUrl(projectId, fileId, name).then((url) => {
      S.fileUrlCache.set(key, url);
      return url;
    });
  }

  function releaseFileUrls(projectId, fileIds) {
    for (const fileId of fileIds || []) {
      if (!fileId) continue;
      const key = projectId + ":" + fileId;
      const url = S.fileUrlCache.get(key);
      S.fileUrlCache.delete(key);
      if (url && url.startsWith("blob:") && typeof global.URL.revokeObjectURL === "function") {
        global.URL.revokeObjectURL(url);
      }
      if (S.storage && typeof S.storage.forgetFileUrl === "function") S.storage.forgetFileUrl(fileId);
    }
  }

  function releaseProjectFileUrls(projectId) {
    const prefix = projectId + ":";
    for (const key of [...S.fileUrlCache.keys()]) {
      if (!key.startsWith(prefix)) continue;
      releaseFileUrls(projectId, [key.slice(prefix.length)]);
    }
  }

  function photoDisplayId(file) {
    if (!file) return null;
    if (file.displayId) return file.displayId;
    const variants = Array.isArray(file.variants) ? file.variants : [];
    return variants.length ? variants[variants.length - 1].id : file.id;
  }

  function photoVariants(file) {
    const variants = file && Array.isArray(file.variants) ? file.variants : [];
    return variants
      .filter((item) => item && item.id)
      .slice()
      .sort((a, b) => (Number(a.width) || 0) - (Number(b.width) || 0));
  }

  const photoRetryBound = new WeakSet();

  // В режиме локального сервера кратковременная недоступность не должна
  // превращать фотографии в «не найдено». Повторяем попытку, пока вкладка
  // открыта и сервер не вернулся.
  function retryPhotoTask(img, task) {
    let attempt = 0;
    function run() {
      return Promise.resolve().then(task).catch((err) => {
        if (!img.isConnected) return null;
        if (!global.UNK_EDITOR_BRIDGE) throw err;
        const delay = Math.min(4000, 400 * Math.pow(1.6, Math.min(attempt, 8)));
        attempt += 1;
        return new Promise((resolve) => global.setTimeout(resolve, delay)).then(() => {
          if (!img.isConnected) return null;
          return run();
        });
      });
    }
    return run();
  }

  function bindPhotoLoadRetry(img) {
    if (photoRetryBound.has(img)) return;
    photoRetryBound.add(img);
    let attempt = 0;
    img.addEventListener("load", () => { attempt = 0; });
    img.addEventListener("error", () => {
      if (!img.isConnected || !global.UNK_EDITOR_BRIDGE) return;
      const baseUrl = img.dataset.photoRetryUrl;
      if (!baseUrl) return;
      attempt += 1;
      const delay = Math.min(5000, 500 * Math.pow(1.5, Math.min(attempt, 8)));
      global.setTimeout(() => {
        if (!img.isConnected) return;
        img.removeAttribute("srcset");
        img.removeAttribute("sizes");
        img.src = baseUrl + (baseUrl.includes("?") ? "&" : "?") + "retry=" + Date.now();
      }, delay);
    });
  }

  function setPhotoImage(img, url, srcset, sizes) {
    bindPhotoLoadRetry(img);
    img.dataset.photoRetryUrl = url;
    if (srcset) {
      img.srcset = srcset;
      if (sizes) img.sizes = sizes;
    } else {
      img.removeAttribute("srcset");
      img.removeAttribute("sizes");
    }
    img.src = url;
  }

  function applyPhotoSources(img, project, file, sizes) {
    return retryPhotoTask(img, () => resolvePhotoSources(img, project, file, sizes));
  }

  function resolvePhotoSources(img, project, file, sizes) {
    const variants = photoVariants(file);
    if (!variants.length) {
      return fileUrlFor(project.id, photoDisplayId(file), file.name).then((url) => {
        if (img.isConnected) setPhotoImage(img, url);
      });
    }
    return Promise.all(variants.map((variant) =>
      fileUrlFor(project.id, variant.id).then((url) => ({
        url,
        width: Math.max(1, Number(variant.width) || 1)
      }))
    )).then((list) => {
      if (!img.isConnected) return;
      list.sort((a, b) => a.width - b.width);
      const largest = list[list.length - 1];
      const srcset = list.length > 1
        ? list.map((item) => item.url + " " + item.width + "w").join(", ")
        : "";
      setPhotoImage(img, largest.url, srcset, sizes);
    });
  }

  function supportsWebp() {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      return canvas.toDataURL("image/webp").startsWith("data:image/webp");
    } catch (err) {
      return false;
    }
  }

  async function loadImage(file) {
    if (typeof global.createImageBitmap === "function") {
      return global.createImageBitmap(file);
    }
    return new Promise((resolve, reject) => {
      const url = global.URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        global.URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        global.URL.revokeObjectURL(url);
        reject(new Error("image decode"));
      };
      img.src = url;
    });
  }

  async function makePhotoVariants(file) {
    if (!file || /^image\/gif$/i.test(file.type || "")) return [];
    // Векторный оригинал не перекодируем: он остаётся SVG и в карточке, и в просмотрщике.
    if (/^image\/svg\+xml$/i.test(file.type || "") || /\.svg$/i.test(file.name || "")) return [];
    try {
      const image = await loadImage(file);
      const width = image.width;
      const height = image.height;
      const maxSide = Math.max(width, height);
      if (!maxSide) return [];
      const targets = Array.from(new Set([400, 800, 1600, 2400].map((size) => Math.min(size, maxSide))))
        .sort((a, b) => a - b);
      const mime = supportsWebp() ? "image/webp" : "image/jpeg";
      const variants = [];
      for (const target of targets) {
        const scale = Math.min(1, target / maxSide);
        const w = Math.max(1, Math.round(width * scale));
        const h = Math.max(1, Math.round(height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.drawImage(image, 0, 0, w, h);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, 0.82));
        if (!blob) continue;
        variants.push({ blob, mime, width: w, height: h });
      }
      if (typeof image.close === "function") image.close();
      return variants;
    } catch (err) {
      return [];
    }
  }

  async function uploadOneFile(project, section, file) {
    const kind = M.sectionConfig(section);
    const original = await S.storage.putFile(
      project.id,
      file,
      file.name || L("Файл"),
      file.type || "application/octet-stream"
    );
    const record = {
      id: original.id,
      name: original.name || file.name || L("Файл"),
      mime: original.mime || file.type || "",
      size: original.size || file.size || 0,
      displayId: null,
      variants: [],
      width: 0,
      height: 0
    };
    if (kind.id === "photo" || kind.id === "scans") {
      const variants = await makePhotoVariants(file);
      const base = String(file.name || "photo").replace(/\.[^.]+$/, "");
      for (const variant of variants) {
        const ext = variant.mime === "image/webp" ? ".webp" : ".jpg";
        const suffix = Math.max(variant.width, variant.height);
        const saved = await S.storage.putFile(project.id, variant.blob, base + "-" + suffix + ext, variant.mime);
        record.variants.push({
          id: saved.id,
          mime: variant.mime,
          size: saved.size || variant.blob.size,
          width: variant.width,
          height: variant.height
        });
        record.displayId = saved.id;
        record.width = variant.width;
        record.height = variant.height;
      }
    }
    return record;
  }

  function deleteFile(project, section, file) {
    const name = file.name || L("Файл");
    if (!global.confirm(L("Удалить файл «") + name + "»?")) return;
    recordUndo(project, null);
    const removed = M.removeFile(project, file.id);
    if (!removed) return;
    addLog(project, L("удалён файл"), name);
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
    releaseFileUrls(project.id, [file.id].concat((file.variants || []).map((item) => item.id)));
  }

  function nodeRemovalKind(node) {
    if (!node) return "";
    if (node.type === "sheet") return "sheet";
    if (node.type !== "section") return "";
    return node.kind === "storage" ? "storage" : "folder";
  }

  function nodeRemovalLabel(kind) {
    if (kind === "sheet") return L("Удалить лист");
    if (kind === "storage") return L("Удалить хранилище");
    return L("Удалить папку");
  }

  function nodeRemovalConfirmation(kind, name) {
    if (kind === "sheet") {
      return L("Удалить лист «{name}»? Его содержимое будет удалено из проекта.", { name });
    }
    if (kind === "storage") {
      return L("Удалить хранилище «{name}»? Его содержимое будет удалено из проекта.", { name });
    }
    return L("Удалить папку «{name}»? Всё её содержимое будет удалено из проекта.", { name });
  }

  // После удаления узла освобождаем только URL-кэш. Сами файлы остаются
  // в хранилище проекта и восстанавливаются вместе с отменой действия.
  function collectNodeFileIds(node) {
    const ids = new Set();
    const visit = (value) => {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) {
        for (const item of value) visit(item);
        return;
      }
      if (typeof value.fileId === "string" && value.fileId) ids.add(value.fileId);
      if (typeof value.portraitFileId === "string" && value.portraitFileId) ids.add(value.portraitFileId);
      if (typeof value.scanFileId === "string" && value.scanFileId) ids.add(value.scanFileId);
      if (typeof value.displayId === "string" && value.displayId) ids.add(value.displayId);
      for (const variant of (value.variants || [])) {
        if (variant && typeof variant.id === "string" && variant.id) ids.add(variant.id);
      }
      for (const file of (value.files || [])) {
        if (!file) continue;
        if (typeof file.id === "string" && file.id) ids.add(file.id);
        if (typeof file.displayId === "string" && file.displayId) ids.add(file.displayId);
        for (const variant of (file.variants || [])) {
          if (variant && typeof variant.id === "string" && variant.id) ids.add(variant.id);
        }
      }
      for (const [key, child] of Object.entries(value)) {
        if (key === "files" || key === "variants") continue;
        if (child && typeof child === "object") visit(child);
      }
    };
    visit(node);
    return Array.from(ids);
  }

  function forgetRemovedNodeViewState(project, node) {
    const sections = [];
    const sheets = [];
    const walk = (item) => {
      if (!item) return;
      if (item.type === "sheet") sheets.push(item.id);
      if (item.type === "section") {
        sections.push(item.id);
        for (const child of (item.children || [])) walk(child);
      }
    };
    walk(node);
    const collapsed = S.collapsed.get(project.id);
    if (collapsed) for (const id of sections) collapsed.delete(id);
    if (S.sectionViews) for (const id of sections) S.sectionViews.delete(id);
    if (S.sectionQueries) for (const id of sections) S.sectionQueries.delete(id);
    if (S.protocolPage) for (const id of sheets) S.protocolPage.delete(id);
  }

  function removeProjectNode(project, node) {
    if (!project || !node || isReadOnly(project)) return false;
    const kind = nodeRemovalKind(node);
    if (!kind) return false;
    const found = M.findNode(project, node.id);
    if (!found || found.node !== node) return false;
    const name = displayTitle(found.node.title) || L("Без названия");
    if (!global.confirm(nodeRemovalConfirmation(kind, name))) return false;
    const fileIds = collectNodeFileIds(found.node);
    recordUndo(project, null);
    if (!M.removeNode(project, found.node.id)) return false;
    const selection = S.selection.get(project.id);
    if (selection && !selectionIsValid(project, selection)) {
      S.selection.set(project.id, found.parent
        ? { type: "section", id: found.parent.id }
        : { type: "project", id: project.id });
    }
    forgetRemovedNodeViewState(project, found.node);
    addLog(project, L(kind === "sheet" ? "удалён лист" : kind === "storage" ? "удалено хранилище" : "удалена папка"), name);
    markDirty(project);
    releaseFileUrls(project.id, fileIds);
    renderAll();
    return true;
  }

  function nodeRemoveButton(project, node) {
    const kind = nodeRemovalKind(node);
    if (!kind) return null;
    const label = nodeRemovalLabel(kind);
    const remove = button("section-remove", "", label);
    remove.innerHTML = I.svg("trash");
    remove.setAttribute("aria-label", label);
    remove.title = label;
    remove.dataset.removeNode = node.id;
    remove.addEventListener("click", (event) => {
      event.stopPropagation();
      removeProjectNode(project, node);
    });
    return remove;
  }

  function previewKind(file) {
    const mime = String(file && file.mime || "").toLowerCase();
    const name = String(file && file.name || "").toLowerCase();
    if (mime.startsWith("image/")) return "image";
    if (mime.startsWith("audio/")) return "audio";
    if (mime.startsWith("video/")) return "video";
    if (mime === "application/pdf" || /\.pdf$/.test(name)) return "pdf";
    if (/\.(jpe?g|png|webp|gif|avif|svg)$/.test(name)) return "image";
    if (/\.(mp3|m4a|ogg|wav|flac|opus)$/.test(name)) return "audio";
    if (/\.(mp4|webm)$/.test(name)) return "video";
    return "other";
  }

  function openImagePreview(project, file, navigation) {
    const MIN_ZOOM = 1;
    const MAX_ZOOM = 8;
    const ZOOM_STEP = 1.5;
    let zoom = MIN_ZOOM;
    let panX = 0;
    let panY = 0;
    let loaded = false;
    let drag = null;
    let loadToken = 0;
    let galleryFiles = navigation && Array.isArray(navigation.files)
      ? navigation.files.filter((item) => item && item.id)
      : [];
    let imageIndex = galleryFiles.findIndex((item) => item.id === file.id);
    if (imageIndex < 0) {
      galleryFiles = [file];
      imageIndex = 0;
    }
    file = galleryFiles[imageIndex];
    const canNavigate = galleryFiles.length > 1;

    const modal = el("div", "modal preview-modal preview-modal--image is-max");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", L("Фото"));

    const bar = el("div", "image-preview__bar");
    const controls = el("div", "image-preview__controls");
    const zoomOut = button("image-preview__btn image-preview__icon-btn", "", L("Уменьшить масштаб"));
    zoomOut.innerHTML = I.svg("zoom-out");
    zoomOut.disabled = true;
    zoomOut.setAttribute("aria-label", L("Уменьшить масштаб"));
    const resetZoom = button("image-preview__btn image-preview__zoom", "100%", L("Сбросить масштаб"));
    resetZoom.disabled = true;
    resetZoom.setAttribute("aria-label", "100% · " + L("Сбросить масштаб"));
    const zoomIn = button("image-preview__btn image-preview__icon-btn", "", L("Увеличить масштаб"));
    zoomIn.innerHTML = I.svg("zoom-in");
    zoomIn.disabled = true;
    zoomIn.setAttribute("aria-label", L("Увеличить масштаб"));
    const separator = el("span", "image-preview__separator");
    separator.setAttribute("aria-hidden", "true");
    const openLink = el("a", "image-preview__btn", "↗");
    openLink.title = L("Открыть в новой вкладке");
    openLink.setAttribute("aria-label", L("Открыть в новой вкладке"));
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    const maxBtn = button("image-preview__btn", "❐", L("Свернуть"));
    maxBtn.setAttribute("aria-label", L("Свернуть"));
    maxBtn.setAttribute("aria-pressed", "true");
    const close = button("image-preview__btn", "✕", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    controls.append(zoomOut, resetZoom, zoomIn, separator, openLink, maxBtn, close);
    const counter = el("span", "image-preview__counter", "");
    counter.hidden = true;
    bar.append(counter, controls);
    modal.appendChild(bar);

    const body = el("div", "image-preview__body");
    const loading = el("p", "preview-loading image-preview__status", L("Загрузка…"));
    body.appendChild(loading);
    const img = el("img", "preview-image");
    img.alt = file.name || L("Фото");
    img.draggable = false;
    img.hidden = true;
    body.appendChild(img);
    const prev = button("image-preview__nav image-preview__nav--prev", "", L("Предыдущее фото"));
    prev.type = "button";
    prev.innerHTML = I.svg("chevron-left");
    prev.setAttribute("aria-label", L("Предыдущее фото"));
    prev.hidden = !canNavigate;
    const next = button("image-preview__nav image-preview__nav--next", "", L("Следующее фото"));
    next.type = "button";
    next.innerHTML = I.svg("chevron-right");
    next.setAttribute("aria-label", L("Следующее фото"));
    next.hidden = !canNavigate;
    body.append(prev, next);
    modal.appendChild(body);

    const overlay = modalOverlay(modal);
    overlay.classList.add("modal-overlay--image", "is-max");

    function baseImageSize() {
      const vw = body.clientWidth;
      const vh = body.clientHeight;
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      const fit = Math.min(vw / nw, vh / nh);
      return { vw, vh, w: nw * fit, h: nh * fit };
    }

    function applyView() {
      if (loaded) {
        const base = baseImageSize();
        const maxX = Math.max(0, (base.w * zoom - base.vw) / 2);
        const maxY = Math.max(0, (base.h * zoom - base.vh) / 2);
        panX = Math.max(-maxX, Math.min(maxX, panX));
        panY = Math.max(-maxY, Math.min(maxY, panY));
      } else {
        panX = 0;
        panY = 0;
      }
      // Масштабируем не CSS-трансформацией готового слоя, а самим layout-размером:
      // так Chrome перерисовывает векторный SVG в целевом масштабе, без мыла.
      const vw = body.clientWidth;
      const vh = body.clientHeight;
      img.style.width = (vw * zoom).toFixed(2) + "px";
      img.style.height = (vh * zoom).toFixed(2) + "px";
      img.style.left = ((vw - vw * zoom) / 2 + panX).toFixed(2) + "px";
      img.style.top = ((vh - vh * zoom) / 2 + panY).toFixed(2) + "px";
      const percent = Math.round(zoom * 100) + "%";
      resetZoom.textContent = percent;
      resetZoom.setAttribute("aria-label", percent + " · " + L("Сбросить масштаб"));
      zoomOut.disabled = !loaded || zoom <= MIN_ZOOM + 0.0001;
      zoomIn.disabled = !loaded || zoom >= MAX_ZOOM - 0.0001;
      resetZoom.disabled = !loaded;
      body.classList.toggle("is-zoomed", loaded && zoom > MIN_ZOOM + 0.0001);
    }

    function zoomAt(factor, clientX, clientY) {
      if (!loaded) return;
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * factor));
      if (Math.abs(next - zoom) < 0.0001) return;
      const ratio = next / zoom;
      const rect = body.getBoundingClientRect();
      const px = (clientX == null ? rect.left + rect.width / 2 : clientX) - rect.left - rect.width / 2;
      const py = (clientY == null ? rect.top + rect.height / 2 : clientY) - rect.top - rect.height / 2;
      panX = px - ratio * (px - panX);
      panY = py - ratio * (py - panY);
      zoom = next;
      applyView();
    }

    function resetView() {
      zoom = MIN_ZOOM;
      panX = 0;
      panY = 0;
      applyView();
    }

    function endDrag(event) {
      if (!drag || event.pointerId !== drag.id) return;
      drag = null;
      try {
        if (body.hasPointerCapture(event.pointerId)) body.releasePointerCapture(event.pointerId);
      } catch (err) { /* захват указателя уже снят */ }
      body.classList.remove("is-dragging");
    }

    zoomOut.addEventListener("click", () => zoomAt(1 / ZOOM_STEP));
    zoomIn.addEventListener("click", () => zoomAt(ZOOM_STEP));
    resetZoom.addEventListener("click", resetView);

    body.addEventListener("wheel", (event) => {
      if (!loaded) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? body.clientHeight : 1;
      const delta = event.deltaY * unit;
      if (delta) zoomAt(Math.exp(-delta * 0.0018), event.clientX, event.clientY);
    }, { passive: false });

    body.addEventListener("pointerdown", (event) => {
      if (event.target.closest(".image-preview__nav")) return;
      if (!loaded || event.button !== 0 || zoom <= MIN_ZOOM + 0.0001) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX, panY };
      try { body.setPointerCapture(event.pointerId); } catch (err) { /* без захвата тоже работает */ }
      body.classList.add("is-dragging");
      event.preventDefault();
    });
    body.addEventListener("pointermove", (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      panX = drag.panX + event.clientX - drag.x;
      panY = drag.panY + event.clientY - drag.y;
      applyView();
    });
    body.addEventListener("pointerup", endDrag);
    body.addEventListener("pointercancel", endDrag);
    body.addEventListener("lostpointercapture", endDrag);
    body.addEventListener("dblclick", (event) => {
      if (!loaded) return;
      event.preventDefault();
      if (zoom > MIN_ZOOM + 0.0001) resetView();
      else zoomAt(2, event.clientX, event.clientY);
    });

    function onResize() {
      if (!modal.isConnected) {
        global.removeEventListener("resize", onResize);
        return;
      }
      applyView();
    }
    global.addEventListener("resize", onResize);

    maxBtn.addEventListener("click", () => {
      const enlarged = modal.classList.toggle("is-max");
      overlay.classList.toggle("is-max", enlarged);
      maxBtn.textContent = enlarged ? "❐" : "▢";
      maxBtn.setAttribute("aria-pressed", String(enlarged));
      const label = L(enlarged ? "Свернуть" : "Развернуть");
      maxBtn.title = label;
      maxBtn.setAttribute("aria-label", label);
      applyView();
    });
    function updateGalleryUi() {
      prev.hidden = !canNavigate;
      next.hidden = !canNavigate;
      counter.hidden = !canNavigate;
      if (canNavigate) counter.textContent = (imageIndex + 1) + " / " + galleryFiles.length;
    }

    function showImageAt(nextIndex) {
      if (!galleryFiles.length) return;
      const total = galleryFiles.length;
      imageIndex = ((nextIndex % total) + total) % total;
      file = galleryFiles[imageIndex];
      const token = ++loadToken;
      loaded = false;
      zoom = MIN_ZOOM;
      panX = 0;
      panY = 0;
      drag = null;
      body.classList.remove("is-dragging");
      img.hidden = true;
      img.alt = file.name || L("Фото");
      loading.hidden = false;
      loading.textContent = L("Загрузка…");
      openLink.hidden = true;
      openLink.removeAttribute("href");
      updateGalleryUi();
      applyView();
      fileUrlFor(project.id, file.id, file.name).then((url) => {
        if (!modal.isConnected || token !== loadToken) return;
        openLink.href = url;
        const handleLoad = () => {
          img.removeEventListener("error", handleError);
          if (!modal.isConnected || token !== loadToken) return;
          loading.hidden = true;
          img.hidden = false;
          openLink.hidden = false;
          loaded = true;
          applyView();
        };
        const handleError = () => {
          img.removeEventListener("load", handleLoad);
          if (!modal.isConnected || token !== loadToken) return;
          img.hidden = true;
          openLink.hidden = true;
          loading.hidden = false;
          loading.textContent = L("Не удалось открыть фото.");
          loaded = false;
          applyView();
        };
        img.addEventListener("load", handleLoad, { once: true });
        img.addEventListener("error", handleError, { once: true });
        img.src = url;
      }).catch(() => {
        if (!modal.isConnected || token !== loadToken) return;
        img.hidden = true;
        openLink.hidden = true;
        loading.hidden = false;
        loading.textContent = L("Не удалось открыть фото.");
        loaded = false;
        applyView();
      });
    }

    function onPreviewKey(event) {
      if (!modal.isConnected || !S || !S.modal || S.modal.overlay !== overlay) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (galleryFiles.length < 2) return;
      event.preventDefault();
      event.stopPropagation();
      showImageAt(imageIndex + (event.key === "ArrowRight" ? 1 : -1));
    }

    prev.addEventListener("click", (event) => {
      event.stopPropagation();
      showImageAt(imageIndex - 1);
    });
    next.addEventListener("click", (event) => {
      event.stopPropagation();
      showImageAt(imageIndex + 1);
    });
    global.addEventListener("keydown", onPreviewKey, true);
    showModal(overlay, () => {
      loadToken += 1;
      global.removeEventListener("resize", onResize);
      global.removeEventListener("keydown", onPreviewKey, true);
      drag = null;
    });
    showImageAt(imageIndex);
  }

  function openFilePreview(project, file, navigation) {
    const kind = previewKind(file);
    if (kind === "image") {
      openImagePreview(project, file, navigation);
      return;
    }
    const modal = el("div", "modal modal--wide preview-modal");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(
      el("h2", null, file.name || L("Файл")),
      el("p", null, (file.mime || L("файл")) + " · " + U.formatSize(file.size))
    );
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const body = el("div", "preview-body");
    const loading = el("p", "preview-loading", L("Загрузка…"));
    body.appendChild(loading);
    modal.appendChild(body);

    const foot = el("div", "modal-foot");
    const openLink = el("a", "btn", L("Открыть в новой вкладке"));
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";
    foot.appendChild(openLink);
    modal.appendChild(foot);
    showModal(modalOverlay(modal));

    const fileContentUrl = fileUrlFor(project.id, file.id);
    fileContentUrl.then((url) => {
      if (!modal.isConnected) return;
      openLink.href = url;
    }).catch(() => {
      if (!modal.isConnected) return;
      openLink.remove();
    });

    fileUrlFor(project.id, file.id).then((url) => {
      if (!modal.isConnected) return;
      loading.remove();
      if (kind === "audio") {
        const audio = el("audio", "preview-audio");
        audio.controls = true;
        audio.preload = "metadata";
        audio.src = url;
        body.appendChild(audio);
      } else if (kind === "video") {
        const video = el("video", "preview-video");
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.src = url;
        body.appendChild(video);
      } else if (kind === "pdf") {
        const frame = el("iframe", "preview-pdf");
        frame.src = url;
        frame.title = file.name || "PDF";
        body.appendChild(frame);
      } else {
        body.appendChild(el("p", "preview-note", L("Предпросмотр этого формата недоступен — откройте файл.")));
      }
    }).catch(() => {
      if (!modal.isConnected) return;
      loading.textContent = L("Не удалось открыть файл.");
    });
  }

  function attachFilePreview(node, project, file, navigation) {
    node.classList.add("is-previewable");
    node.tabIndex = 0;
    node.setAttribute("role", "button");
    node.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      openFilePreview(project, file, navigation);
    });
    node.addEventListener("keydown", (event) => {
      if (event.target !== node) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openFilePreview(project, file, navigation);
      }
    });
  }

  function rejectedMessage(section, rejected) {
    const kind = M.sectionConfig(section);
    const names = rejected.map((f) => f.name).join(", ");
    let help = "";
    if (kind.id === "photo" || kind.id === "scans") help = L(" Доступны JPG, PNG, WebP, GIF, AVIF и SVG.");
    else if (kind.id === "book") help = L(" Доступен PDF.");
    return L("Формат не поддерживается: ") + names + "." + help;
  }

  async function moveFilesToTray(project, files, undo) {
    if (!files || !files.length) return [];
    if (undo) recordUndo(project, null);
    const tray = M.ensureSection(project, "tray");
    const moved = [];
    for (const file of files) {
      try {
        const record = await uploadOneFile(project, tray, file);
        tray.files = tray.files || [];
        tray.files.push(record);
        moved.push(record);
      } catch (err) {
        global.alert(L("Не удалось перенести файл «") + file.name + L("» в лоток."));
      }
    }
    if (moved.length) {
      addLog(project, L("перенесены в лоток"), moved.map((file) => file.name).join(", ").slice(0, 200));
      markDirty(project);
      renderTree();
      renderPane();
      renderHeader();
    }
    return moved;
  }

  async function uploadFilesToSection(project, section, files) {
    const allowed = [];
    const rejected = [];
    for (const file of files) {
      if (M.isFileAllowed(section, file)) allowed.push(file);
      else rejected.push(file);
    }
    if (!allowed.length && !rejected.length) return [];

    recordUndo(project, null);
    const added = [];
    for (const file of allowed) {
      try {
        const record = await uploadOneFile(project, section, file);
        section.files = section.files || [];
        section.files.push(record);
        added.push(record);
      } catch (err) {
        global.alert(L("Не удалось загрузить файл «") + file.name + "».");
      }
    }
    const moved = await moveFilesToTray(project, rejected, false);
    if (rejected.length) {
      global.alert(rejectedMessage(section, rejected) +
        (moved.length ? L(" Оригиналы перенесены в «Лоток».") : ""));
    }
    if (added.length) {
      addLog(project, L("загружены файлы"), added.map((f) => f.name).join(", ").slice(0, 200));
      markDirty(project);
      renderTree();
      renderPane();
      renderHeader();
    }
    return added;
  }

  function chooseFilesForSection(project, section, options) {
    const cfg = M.sectionConfig(section);
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    if (cfg.accept) input.accept = cfg.accept;
    input.style.display = "none";
    document.body.appendChild(input);
    input.addEventListener("change", async () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (files.length) {
        if (options && options.selectSection) {
          rememberSelection(project, S.selection.get(project.id));
          S.selection.set(project.id, { type: "section", id: section.id });
          revealSelection(project, { type: "section", id: section.id });
        }
        await uploadFilesToSection(project, section, files);
      }
    });
    input.addEventListener("cancel", () => input.remove());
    input.click();
  }

  async function uploadPhotosForBlock(project, sheet, block, files) {
    const allowed = [];
    const rejected = [];
    for (const file of files) {
      if (M.isFileAllowed("photo", file)) allowed.push(file);
      else rejected.push(file);
    }
    const moved = await moveFilesToTray(project, rejected, true);
    if (rejected.length) {
      global.alert(L("Формат не поддерживается: ") + rejected.map((f) => f.name).join(", ") + "." +
      L(" Доступны JPG, PNG, WebP, GIF, AVIF и SVG.") +
        (moved.length ? L(" Оригиналы перенесены в «Лоток».") : ""));
    }
    if (!allowed.length) return;
    const slots = 2 - (block.items || []).length;
    if (slots <= 0) return;
    const chosen = allowed.slice(0, slots);

    recordUndo(project, null);
    let section = (project.nodes || []).find((node) =>
      node.type === "section" && M.sectionConfig(node).id === "photo");
    if (!section) {
      section = M.addStorageSection(project, "photo");
      addLog(project, L("добавлен раздел"), section.title);
    }

    const added = [];
    for (const file of chosen) {
      try {
        const record = await uploadOneFile(project, section, file);
        section.files = section.files || [];
        section.files.push(record);
        added.push(record);
      } catch (err) {
        global.alert(L("Не удалось загрузить файл «") + file.name + "».");
      }
    }
    if (!added.length) return;
    addLog(project, L("загружены фото"), added.map((f) => f.name).join(", ").slice(0, 200));
    block.items = block.items || [];
    for (const record of added) {
      if (block.items.length >= 2) break;
      block.items.push({ fileId: record.id, caption: "" });
    }
    if (block.items.length >= 2) block.layout = "pair";
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
  }

  function choosePhotosForBlock(project, sheet, block) {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = M.storageKind("photo").accept;
    input.style.display = "none";
    document.body.appendChild(input);
    input.addEventListener("change", async () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (files.length) await uploadPhotosForBlock(project, sheet, block, files);
    });
    input.addEventListener("cancel", () => input.remove());
    input.click();
  }

  function openPhotoPicker(project, onPick) {
    const modal = el("div", "modal modal--narrow");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(el("h2", null, L("Выбрать фото")), el("p", null, L("Фотоматериалы проекта")));
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const photos = M.findPhotoFiles(project);
    if (!photos.length) {
      modal.appendChild(el("div", "modal-empty", L("В фотоматериалах пока нет фото. Загрузите их кнопкой «Загрузить фото» в блоке.")));
    } else {
      const grid = el("div", "photo-picker");
      for (const row of photos) {
        const file = row.file;
        const choice = button("photo-choice");
        const thumb = el("span", "photo-choice__thumb");
        const img = el("img");
        img.alt = file.name || L("Фото");
        thumb.appendChild(img);
        applyPhotoSources(img, project, file, "(max-width: 900px) 50vw, 240px")
          .catch(() => {});
        choice.append(thumb, el("span", "photo-choice__name", file.name || L("Фото")));
        choice.addEventListener("click", () => {
          closeModal();
          onPick(file);
        });
        grid.appendChild(choice);
      }
      modal.appendChild(grid);
    }
    showModal(modalOverlay(modal));
  }

  function addPhotoToBlock(project, sheet, block, file) {
    if (block.items && block.items.length >= 2) return;
    recordUndo(project, null);
    block.items = block.items || [];
    block.items.push({ fileId: file.id, caption: "" });
    if (block.items.length >= 2) block.layout = "pair";
    else block.layout = "single";
    addLog(project, L("добавлено фото на лист"), file.name || "");
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
  }

  function removePhotoFromBlock(project, sheet, block, index) {
    recordUndo(project, null);
    block.items.splice(index, 1);
    if (block.items.length < 2) block.layout = "single";
    // Подписи-переводы хранятся по индексу фото: после удаления сдвигаем их,
    // чтобы перевод остался привязан к той же фотографии.
    if (M.shiftCaptionTranslations) M.shiftCaptionTranslations(sheet, block.id, index);
    addLog(project, L("удалено фото с листа"), "");
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
  }

  /* ---------- верхняя полоса ---------- */

  function renderHeader() {
    const statusEl = byId("saveStatus");
    if (!statusEl) return;
    const project = activeProject();
    const readOnly = isReadOnly(project);
    const undoBtn = byId("undoBtn");
    const redoBtn = byId("redoBtn");
    const modeBtn = byId("modeBtn");
    const checkBtn = byId("checkBtn");
    const searchBtn = byId("searchBtn");
    const saveBtn = byId("saveBtn");
    if (undoBtn) {
      undoBtn.hidden = !project || readOnly;
      undoBtn.disabled = !project || readOnly || !H.canUndo(project);
    }
    if (redoBtn) {
      redoBtn.hidden = !project || readOnly;
      redoBtn.disabled = !project || readOnly || !H.canRedo(project);
    }
    if (modeBtn) {
      modeBtn.hidden = !project;
      modeBtn.textContent = readOnly ? L("Редактировать") : L("Режим чтения");
      modeBtn.classList.toggle("is-read", readOnly);
      const versionLocked = project ? isVersionLockedProject(project) : false;
      modeBtn.disabled = versionLocked;
      modeBtn.title = versionLocked
        ? L("Требуется редактор версии ") + M.normalizeEditorVersion(project.minEditorVersion)
        : "";
    }
    if (checkBtn) checkBtn.hidden = !project;
    if (searchBtn) searchBtn.hidden = !project;
    /* @site-only:begin */
    const publishBtn = byId("publishBtn");
    if (publishBtn) {
      publishBtn.hidden = !project || !canPublishProject();
      publishBtn.textContent = L("Опубликовать");
      const article = project ? S.published.get(project.id) : null;
      publishBtn.title = article
        ? L(isPublicEditor() ? "Отправлено на проверку" : "Опубликовано") + " · " + article.no
        : L("Опубликовать проект на сайте?");
      publishBtn.setAttribute("aria-label", publishBtn.title);
      publishBtn.classList.toggle("is-published", Boolean(article));
    }
    /* @site-only:end */
    if (saveBtn) {
      saveBtn.hidden = !project;
      const target = project ? getFileTarget(project.id) : null;
      saveBtn.title = target
        ? L("Сохранить в ") + targetLabel(target) + L(" (Shift — выбрать другое место)")
        : L("Сохранить .unk (первый раз — выбрать место)");
    }
    if (!project) {
      statusEl.textContent = "";
      statusEl.title = "";
      return;
    }
    const st = getSaveState(project);
    statusEl.textContent = readOnly
      ? L("Режим чтения")
      : st.status === "error"
        ? L("Ошибка сохранения")
        : (st.status === "saving" || st.dirty ? L("Сохранение…") : L("Сохранено"));
    statusEl.title = st.error ? String(st.error.message || st.error) : "";
  }

  /* ---------- нижняя полоса проектов ---------- */

  function renderBar() {
    const bar = byId("projectbar");
    if (!bar) return;
    bar.innerHTML = "";

    if (!S.open.size) {
      bar.appendChild(el("span", "bar-empty", L("Проекты появятся здесь")));
    } else {
      const scroll = el("div", "bar-scroll");
      for (const project of S.open.values()) {
        const tab = el("div", "ptab" + (project.id === S.activeId ? " is-active" : ""));
        tab.tabIndex = 0;
        tab.setAttribute("role", "button");
        const ico = el("span", "ptab-ico");
        ico.innerHTML = I.svg("project-c");
        const name = el("span", "ptab-name", labelOf(project.title, L("Без названия")));
        const close = button("ptab-close", "×", L("Закрыть проект"));
        close.setAttribute("aria-label", L("Закрыть проект «") + labelOf(project.title, L("Без названия")) + "»");
        close.addEventListener("click", (event) => {
          event.stopPropagation();
          closeProject(project.id);
        });
        tab.addEventListener("click", () => setActive(project.id));
        tab.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setActive(project.id);
          }
        });
        tab.append(ico, name, close);
        scroll.appendChild(tab);
      }
      bar.appendChild(scroll);
    }

    const actions = el("div", "bar-actions");
    const open = button("bar-open", null, L("Открыть проект"));
    open.setAttribute("aria-label", L("Открыть проект"));
    const openIcon = el("span", "bar-open__icon");
    openIcon.innerHTML = I.svg("folder");
    open.append(openIcon);
    open.addEventListener("click", openProjectModal);
    const add = button("bar-add", "+", L("Новый проект"));
    add.setAttribute("aria-label", L("Новый проект"));
    add.addEventListener("click", openNewProjectModal);
    actions.append(open, add);
    bar.appendChild(actions);
  }

  /* ---------- пустое поле и основная область ---------- */

  const TREE_WIDTH_DEFAULT = 320;
  const TREE_WIDTH_MIN = 260;
  const TREE_WIDTH_MAX = 640;
  const TREE_WIDTH_STORAGE = "unk-editor-tree-width";

  function effectiveTreeWidth(value) {
    const viewport = Number(global.innerWidth) || 1600;
    const viewportMax = Math.max(TREE_WIDTH_MIN, viewport - 430);
    const max = Math.max(TREE_WIDTH_MIN, Math.min(TREE_WIDTH_MAX, viewportMax));
    const width = Number.isFinite(Number(value)) ? Number(value) : TREE_WIDTH_DEFAULT;
    return Math.round(Math.max(TREE_WIDTH_MIN, Math.min(max, width)));
  }

  function setTreeWidth(value, persist) {
    if (!S) return;
    S.treeWidth = effectiveTreeWidth(value);
    const workspace = document.querySelector("#main .workspace");
    if (workspace) workspace.style.setProperty("--tree-width", S.treeWidth + "px");
    if (persist) {
      try { global.localStorage.setItem(TREE_WIDTH_STORAGE, String(S.treeWidth)); } catch (err) { /* ignore */ }
    }
  }

  function bindTreeResizer(resizer) {
    resizer.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = S.treeWidth;
      resizer.classList.add("is-dragging");
      document.body.classList.add("is-resizing-tree");
      try { resizer.setPointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      const move = (moveEvent) => setTreeWidth(startWidth + moveEvent.clientX - startX, false);
      const stop = () => {
        resizer.classList.remove("is-dragging");
        document.body.classList.remove("is-resizing-tree");
        resizer.removeEventListener("pointermove", move);
        resizer.removeEventListener("pointerup", stop);
        resizer.removeEventListener("pointercancel", stop);
        setTreeWidth(S.treeWidth, true);
      };
      resizer.addEventListener("pointermove", move);
      resizer.addEventListener("pointerup", stop);
      resizer.addEventListener("pointercancel", stop);
    });
    resizer.addEventListener("dblclick", () => setTreeWidth(TREE_WIDTH_DEFAULT, true));
    resizer.addEventListener("keydown", (event) => {
      let next = null;
      if (event.key === "ArrowLeft") next = S.treeWidth - 16;
      else if (event.key === "ArrowRight") next = S.treeWidth + 16;
      else if (event.key === "Home") next = TREE_WIDTH_DEFAULT;
      if (next == null) return;
      event.preventDefault();
      setTreeWidth(next, true);
    });
  }

  function renderMain() {
    const main = byId("main");
    if (!main) return;
    const project = activeProject();
    main.innerHTML = "";

    if (!project) {
      const empty = el("div", "empty-screen");
      const ico = el("div", "empty-icon");
      ico.innerHTML = I.svg("project-c");
      const h = el("h2", null, L("Пока нет открытых проектов"));
      const p = el("p", null, L("Создайте новый проект или откройте существующий."));
      const actions = el("div", "empty-actions");
      const newBtn = button("btn btn--primary", L("+ Новый проект"));
      newBtn.addEventListener("click", openNewProjectModal);
      const openBtn = button("btn", L("Открыть проект"));
      openBtn.addEventListener("click", openProjectModal);
      actions.append(newBtn, openBtn);
      empty.append(ico, h, p, actions);
      main.appendChild(empty);
      return;
    }

    const workspace = el("div", "workspace");
    const tree = el("aside", "tree");
    tree.id = "tree";
    tree.setAttribute("role", "tree");
    tree.setAttribute("aria-label", L("Структура проекта"));
    const pane = el("section", "pane");
    pane.id = "pane";
    const resizer = el("div", "tree-resizer");
    resizer.id = "treeResizer";
    resizer.tabIndex = 0;
    resizer.setAttribute("role", "separator");
    resizer.setAttribute("aria-orientation", "vertical");
    resizer.setAttribute("aria-label", L("Изменить ширину дерева"));
    resizer.title = L("Изменить ширину дерева · двойной щелчок — сбросить");
    workspace.append(tree, resizer, pane);
    main.appendChild(workspace);
    setTreeWidth(S.treeWidth, false);
    bindTreeResizer(resizer);
    renderTree();
    renderPane();
  }

  function elementPath(node) {
    const parts = [];
    let current = node;
    while (current && current !== document.body && current.parentElement) {
      let index = 0;
      for (let sibling = current.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
        if (sibling.tagName === current.tagName) index += 1;
      }
      parts.unshift(current.tagName.toLowerCase() + ":" + index);
      current = current.parentElement;
    }
    return parts.join(">");
  }

  function elementByPath(path) {
    let current = document.body;
    for (const part of String(path || "").split(">")) {
      const cut = part.lastIndexOf(":");
      if (cut < 0) return null;
      const tag = part.slice(0, cut);
      const index = Number(part.slice(cut + 1));
      let found = null;
      let seen = 0;
      for (const child of current.children) {
        if (child.tagName.toLowerCase() === tag) {
          if (seen === index) { found = child; break; }
          seen += 1;
        }
      }
      if (!found) return null;
      current = found;
    }
    return current;
  }

  function captureViewState() {
    const state = { scroll: [], focus: null };
    for (const selector of ["#tree", "#pane", ".bar-scroll"]) {
      const node = document.querySelector(selector);
      if (node) state.scroll.push({ selector, top: node.scrollTop, left: node.scrollLeft });
    }
    const active = document.activeElement;
    const app = byId("app");
    if (active && active !== document.body && app && app.contains(active)) {
      const focus = { path: elementPath(active) };
      try {
        if (typeof active.selectionStart === "number") {
          focus.start = active.selectionStart;
          focus.end = active.selectionEnd;
          focus.direction = active.selectionDirection;
        }
      } catch (err) { /* not a text field */ }
      state.focus = focus;
    }
    return state;
  }

  function restoreViewState(state) {
    for (const item of state.scroll || []) {
      const node = document.querySelector(item.selector);
      if (!node) continue;
      node.scrollTop = item.top;
      node.scrollLeft = item.left;
    }
    if (!state.focus) return;
    const node = elementByPath(state.focus.path);
    if (!node || typeof node.focus !== "function") return;
    if (document.activeElement !== node) node.focus({ preventScroll: true });
    if (state.focus.start != null && typeof node.setSelectionRange === "function") {
      try { node.setSelectionRange(state.focus.start, state.focus.end, state.focus.direction || undefined); } catch (err) { /* not supported */ }
    }
  }

  function renderAll() {
    if (!S) return;
    const view = captureViewState();
    localizeTopbar();
    renderHeader();
    renderBar();
    renderMain();
    restoreViewState(view);
  }

  function localizeTopbar() {
    const brandTag = document.querySelector(".brand__tag");
    if (brandTag) brandTag.textContent = brandLabel();
    const both = (id, key) => {
      const node = byId(id);
      if (!node) return;
      node.title = L(key);
      node.setAttribute("aria-label", L(key));
    };
    both("checkBtn", "Проверить проект");
    both("helpBtn", "Частые вопросы о редакторе");
    both("searchBtn", "Поиск по проекту");
    both("uiLangSelect", "Язык интерфейса");
    const save = byId("saveBtn");
    if (save) save.setAttribute("aria-label", L("Сохранить .unk"));
    const undo = byId("undoBtn");
    if (undo) {
      undo.title = L("Отменить (Ctrl+Z)");
      undo.setAttribute("aria-label", L("Отменить"));
    }
    const redo = byId("redoBtn");
    if (redo) {
      redo.title = L("Повторить (Ctrl+Shift+Z)");
      redo.setAttribute("aria-label", L("Повторить"));
    }
  }

  function brandLabel() {
    if (S.mode === "offline") return L("офлайн редактор");
    /* @site-only:begin */
    if (S.mode !== "offline") return L("онлайн редактор");
    /* @site-only:end */
    return L("офлайн редактор");
  }

  /* ---------- дерево ---------- */

  function clearTreeDropMarks() {
    const tree = byId("tree");
    if (!tree) return;
    tree.querySelectorAll(".drop-before, .drop-after, .drop-inside").forEach((row) => {
      row.classList.remove("drop-before", "drop-after", "drop-inside");
    });
  }

  function treeDropPosition(project, drag, row, ratio) {
    if (!drag || !row) return null;
    const type = row.dataset.nodeType;
    const id = row.dataset.nodeId;
    if (!type || !id) return null;
    if (type === "project") return { targetId: id, position: "inside" };
    if (id === drag.id || type === "special") return null;
    const target = M.findNode(project, id);
    if (!target) return null;
    if (drag.type === "section") {
      if (type !== "section" && !(type === "sheet" && target.root)) return null;
      if (!target.root) return null;
      return { targetId: id, position: ratio < 0.5 ? "before" : "after" };
    }
    if (drag.type === "sheet") {
      const source = M.findNode(project, drag.id);
      const sourceIsParticipant = Boolean(source && isParticipantSheet(source.node));
      if (type === "sheet") {
        const targetSection = target.root ? null : target.parent;
        const targetIsParticipant = Boolean(targetSection && M.sectionConfig(targetSection).id === "participants");
        if (sourceIsParticipant !== targetIsParticipant) return null;
        return { targetId: id, position: ratio < 0.5 ? "before" : "after" };
      }
      if (type === "section") {
        const targetProfile = M.sectionConfig(target.node).id;
        if (sourceIsParticipant && targetProfile !== "participants") return null;
        if (!sourceIsParticipant && targetProfile === "participants") return null;
        if (M.sectionConfig(target.node).canSheets && ratio > 0.22 && ratio < 0.78) {
          return { targetId: id, position: "inside" };
        }
        if (target.root) return { targetId: id, position: ratio < 0.5 ? "before" : "after" };
      }
    }
    return null;
  }

  function moveTreeNode(project, drag, targetId, position, actor) {
    if (!project || !drag) return false;
    const source = M.findNode(project, drag.id);
    if (!source || source.node.type === "special" || source.node.id === targetId) return false;
    if (drag.type !== "section" && drag.type !== "sheet") return false;
    if (drag.type === "section" && source.node.kind === "storage") return false;
    let target = null;
    if (position === "inside" && targetId !== project.id) {
      target = M.findNode(project, targetId);
      if (drag.type !== "sheet" || !target || target.node.type !== "section" || !M.sectionConfig(target.node).canSheets) return false;
      const targetProfile = M.sectionConfig(target.node).id;
      if (isParticipantSheet(source.node) && targetProfile !== "participants") return false;
      if (targetProfile === "participants" && !isParticipantSheet(source.node)) return false;
    } else if (position !== "inside") {
      target = M.findNode(project, targetId);
      if (!target || target.node.type === "special") return false;
      if (drag.type === "section" && !target.root) return false;
      if (drag.type === "sheet" && target.node.type === "section" && !target.root) return false;
      if (drag.type === "sheet" && isParticipantSheet(source.node)) {
        const targetSection = target.root ? null : target.parent;
        if (!targetSection || M.sectionConfig(targetSection).id !== "participants") return false;
      }
    }

    const fromArr = source.parent ? (source.parent.children || (source.parent.children = [])) : project.nodes;
    const fromIndex = fromArr.indexOf(source.node);
    if (fromIndex < 0) return false;
    recordUndo(project, null);
    fromArr.splice(fromIndex, 1);

    if (position === "inside") {
      if (targetId === project.id) {
        project.nodes.push(source.node);
      } else {
        const inside = M.findNode(project, targetId);
        inside.node.children = inside.node.children || [];
        inside.node.children.push(source.node);
        const collapsed = S.collapsed.get(project.id);
        if (collapsed) collapsed.delete(targetId);
      }
    } else {
      const fresh = M.findNode(project, targetId);
      const destArr = drag.type === "sheet" && !fresh.root ? (fresh.parent.children || (fresh.parent.children = [])) : project.nodes;
      const destIndex = destArr.indexOf(fresh.node);
      if (destIndex < 0) {
        fromArr.splice(fromIndex, 0, source.node);
        return false;
      }
      destArr.splice(destIndex + (position === "after" ? 1 : 0), 0, source.node);
    }
    const moveAction = drag.type === "section" ? L("перемещён раздел") : L("перемещён лист");
    if (actor) J.add(project, actor, moveAction, source.node.title || "");
    else addLog(project, moveAction, source.node.title || "");
    markDirty(project);
    renderAll();
    return true;
  }

  /* ---------- файлы из проводника: drop на раздел/лист/корень ---------- */

  let fileHoverNode = null;
  let fileDragDepth = 0;

  function eventHasFiles(event) {
    const dt = event && event.dataTransfer;
    if (!dt || !dt.types) return false;
    return Array.from(dt.types).includes("Files");
  }

  function clearFileHover() {
    if (fileHoverNode) fileHoverNode.classList.remove("is-file-over");
    fileHoverNode = null;
  }

  function markFileHover(node) {
    if (node && node.dataset && node.dataset.dropSection) {
      const project = activeProject();
      const found = project ? M.findNode(project, node.dataset.dropSection) : null;
      if (found && found.node.type === "section" && M.sectionConfig(found.node).id === "participants") node = null;
    }
    if (fileHoverNode === node) return;
    clearFileHover();
    if (node) {
      fileHoverNode = node;
      node.classList.add("is-file-over");
    }
  }

  async function dropFilesByKind(project, files) {
    const groups = { photo: [], audio: [], video: [], documents: [], tray: [] };
    const kinds = ["photo", "audio", "video", "documents"];
    for (const file of files) {
      let kind = "tray";
      for (const candidate of kinds) {
        if (M.isFileAllowed(candidate, file)) { kind = candidate; break; }
      }
      groups[kind].push(file);
    }
    for (const kind of Object.keys(groups)) {
      if (!groups[kind].length) continue;
      const section = M.ensureSection(project, kind);
      await uploadFilesToSection(project, section, groups[kind]);
    }
  }

  async function dropFilesOnSheet(project, sheet, files) {
    if (sheet.kind && sheet.kind !== "normal") {
      await dropFilesByKind(project, files);
      return;
    }
    const images = files.filter((file) => M.isFileAllowed("photo", file));
    const others = files.filter((file) => !M.isFileAllowed("photo", file));
    let remaining = images.slice();
    while (remaining.length) {
      let block = (sheet.blocks || []).find((item) => item.type === "images" && (item.items || []).length < 2);
      if (!block) {
        recordUndo(project, null);
        block = M.createImageBlock();
        sheet.blocks = sheet.blocks || [];
        sheet.blocks.push(block);
        addLog(project, L("добавлен блок картинок"), sheet.title || "");
        markDirty(project);
      }
      const slots = 2 - (block.items || []).length;
      const take = remaining.splice(0, Math.max(1, slots));
      await uploadPhotosForBlock(project, sheet, block, take);
      if (!block.items || block.items.length >= 2) continue;
      break;
    }
    if (others.length) await dropFilesByKind(project, others);
  }

  async function dropFilesOnTarget(project, node, files) {
    if (!files.length) return;
    if (node.dataset.dropBlock) {
      const sheetFound = M.findNode(project, node.dataset.dropSheet || "");
      if (sheetFound && sheetFound.node.type === "sheet") {
        const block = (sheetFound.node.blocks || []).find((item) => item.id === node.dataset.dropBlock && item.type === "images");
        if (block) {
          await uploadPhotosForBlock(project, sheetFound.node, block, files);
          return;
        }
      }
    }
    if (node.dataset.dropSection) {
      const found = M.findNode(project, node.dataset.dropSection);
      if (found && found.node.type === "section") {
        await uploadFilesToSection(project, found.node, files);
        return;
      }
    }
    if (node.dataset.dropSheet) {
      const found = M.findNode(project, node.dataset.dropSheet);
      if (found && found.node.type === "sheet") {
        await dropFilesOnSheet(project, found.node, files);
        return;
      }
    }
    await dropFilesByKind(project, files);
  }

  function onFileDragOver(event) {
    if (!eventHasFiles(event)) return false;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    const target = event.target.closest && event.target.closest("[data-drop-block], [data-drop-section], [data-drop-sheet], [data-drop-project]");
    markFileHover(target || null);
    return true;
  }

  async function onFileDrop(event) {
    if (!eventHasFiles(event)) return false;
    event.preventDefault();
    const files = Array.from(event.dataTransfer.files || []).filter(Boolean);
    clearFileHover();
    fileDragDepth = 0;
    document.body.classList.remove("is-file-drag");
    if (!files.length) return true;
    const project = activeProject();
    if (!project) return true;
    if (isReadOnly(project)) {
      global.alert(L("Проект открыт в режиме чтения. Включите редактирование, чтобы добавлять файлы."));
      return true;
    }
    const target = event.target.closest && event.target.closest("[data-drop-block], [data-drop-section], [data-drop-sheet], [data-drop-project]");
    try {
      await dropFilesOnTarget(project, target || document.createElement("div"), files);
    } catch (err) {
      console.error(err);
      global.alert(L("Не удалось добавить файлы: ") + (err && err.message || err));
    }
    return true;
  }

  function treeGhostLabel(row) {
    const label = row.querySelector(".tree-label");
    return label ? label.textContent || "" : "";
  }

  function positionTreeGhost(drag) {
    if (!drag || !drag.ghost) return;
    const width = drag.ghost.offsetWidth || 180;
    const height = drag.ghost.offsetHeight || 34;
    const x = Math.max(8, Math.min(drag.clientX + 12, global.innerWidth - width - 8));
    const y = Math.max(8, Math.min(drag.clientY + 14, global.innerHeight - height - 8));
    drag.ghost.style.transform = "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0)";
  }

  function updateTreeDropAt(drag) {
    if (!drag || !S || drag.projectId !== S.activeId) return;
    const project = activeProject();
    const tree = byId("tree");
    const point = document.elementFromPoint(drag.clientX, drag.clientY);
    let row = point && point.closest ? point.closest(".tree-row") : null;
    clearTreeDropMarks();
    drag.drop = null;
    if (!project || !tree) return;
    if ((!row || !tree.contains(row)) && point && tree.contains(point)) {
      let best = null;
      let distance = Infinity;
      for (const candidate of tree.querySelectorAll(".tree-row")) {
        const box = candidate.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (drag.clientY - box.top) / (box.height || 1)));
        if (!treeDropPosition(project, drag, candidate, ratio)) continue;
        const nextDistance = Math.abs((box.top + box.bottom) / 2 - drag.clientY);
        if (nextDistance < distance) {
          best = candidate;
          distance = nextDistance;
        }
      }
      if (best) row = best;
    }
    if (!row || !tree.contains(row)) return;
    const rect = row.getBoundingClientRect();
    const ratio = rect.height ? (drag.clientY - rect.top) / rect.height : 0.5;
    const drop = treeDropPosition(project, drag, row, ratio);
    if (!drop) return;
    drag.drop = drop;
    row.classList.add(drop.position === "inside" ? "drop-inside" : drop.position === "before" ? "drop-before" : "drop-after");
  }

  function stopTreeAutoScroll() {
    if (treeScrollFrame) global.cancelAnimationFrame(treeScrollFrame);
    treeScrollFrame = 0;
  }

  function treeAutoScrollSpeed(drag, tree) {
    if (!drag || !tree) return 0;
    const rect = tree.getBoundingClientRect();
    const edge = 38;
    if (drag.clientY < rect.top + edge) {
      return -Math.max(2, Math.ceil((rect.top + edge - drag.clientY) / edge * 14));
    }
    if (drag.clientY > rect.bottom - edge) {
      return Math.max(2, Math.ceil((drag.clientY - (rect.bottom - edge)) / edge * 14));
    }
    return 0;
  }

  function ensureTreeAutoScroll() {
    const tree = byId("tree");
    if (treeScrollFrame) return;
    if (!treeDrag || !tree || !treeAutoScrollSpeed(treeDrag, tree)) return;
    const tick = () => {
      treeScrollFrame = 0;
      if (!treeDrag || !treeDrag.projectId || treeDrag.projectId !== (S && S.activeId)) return;
      const currentTree = byId("tree");
      const drag = treeDrag;
      if (!currentTree) return;
      const speed = treeAutoScrollSpeed(drag, currentTree);
      if (!speed) return;
      const before = currentTree.scrollTop;
      currentTree.scrollTop = Math.max(0, Math.min(currentTree.scrollHeight - currentTree.clientHeight, before + speed));
      if (currentTree.scrollTop !== before) {
        updateTreeDropAt(drag);
        treeScrollFrame = global.requestAnimationFrame(tick);
      }
    };
    treeScrollFrame = global.requestAnimationFrame(tick);
  }

  function createTreeGhost(row) {
    const ghost = el("div", "tree-drag-ghost");
    ghost.setAttribute("aria-hidden", "true");
    const icon = row.querySelector(".tree-ico");
    if (icon) ghost.appendChild(icon.cloneNode(true));
    ghost.appendChild(el("span", "tree-drag-ghost__label", treeGhostLabel(row)));
    document.body.appendChild(ghost);
    return ghost;
  }

  function beginTreeDrag(pending, event) {
    if (!treePointer || treePointer !== pending) return;
    if (pending.timer) global.clearTimeout(pending.timer);
    pending.timer = 0;
    const row = pending.row;
    if (!row.isConnected) {
      treePointer = null;
      return;
    }
    treePointer = null;
    treeDrag = {
      projectId: pending.projectId,
      id: pending.id,
      type: pending.type,
      pointerId: pending.pointerId,
      row,
      ghost: createTreeGhost(row),
      clientX: event.clientX,
      clientY: event.clientY,
      drop: null
    };
    row.classList.add("is-dragging");
    document.body.classList.add("is-tree-dragging");
    positionTreeGhost(treeDrag);
    updateTreeDropAt(treeDrag);
    ensureTreeAutoScroll();
    if (event.cancelable) event.preventDefault();
  }

  function endTreePointer(cancel, event) {
    if (treePointer) {
      if (treePointer.timer) global.clearTimeout(treePointer.timer);
      treePointer.timer = 0;
      treePointer = null;
    }
    if (!treeDrag) return;
    const drag = treeDrag;
    if (event && !cancel) {
      drag.clientX = event.clientX;
      drag.clientY = event.clientY;
      positionTreeGhost(drag);
      updateTreeDropAt(drag);
    }
    stopTreeAutoScroll();
    clearTreeDropMarks();
    clearFileHover();
    if (drag.row) {
      drag.row.classList.remove("is-dragging");
      try { drag.row.releasePointerCapture(drag.pointerId); } catch (err) { /* синтетические события без захвата */ }
    }
    if (drag.ghost) drag.ghost.remove();
    document.body.classList.remove("is-tree-dragging");
    treeDrag = null;
    if (!cancel && drag.drop) {
      if (S) S.suppressTreeClickUntil = Date.now() + 140;
      moveTreeNode(activeProject(), drag, drag.drop.targetId, drag.drop.position);
    } else if (S) {
      S.suppressTreeClickUntil = Date.now() + 140;
    }
  }

  function cancelTreeInteraction() {
    if (treeDrag) endTreePointer(true);
    if (treePointer) {
      if (treePointer.timer) global.clearTimeout(treePointer.timer);
      treePointer.timer = 0;
      treePointer = null;
    }
  }

  function startTreePointer(event, row, opts, project) {
    if (treePointer || treeDrag) return;
    if (event.button != null && event.button !== 0) return;
    if (event.target && event.target.closest && event.target.closest("button")) return;
    if (!project || project.id !== S.activeId || isReadOnly(project)) return;
    const pending = {
      pointerId: event.pointerId,
      pointerType: event.pointerType || "mouse",
      projectId: project.id,
      id: opts.nodeId,
      type: opts.nodeType,
      row,
      startX: event.clientX,
      startY: event.clientY,
      lastEvent: event,
      scrollTop: (byId("tree") || {}).scrollTop || 0,
      timer: 0,
      scrolled: false
    };
    treePointer = pending;
    try { row.setPointerCapture(event.pointerId); } catch (err) { /* захват необязателен */ }
    if (pending.pointerType === "touch") {
      if (event.cancelable) event.preventDefault();
      pending.timer = global.setTimeout(() => {
        if (treePointer === pending) beginTreeDrag(pending, pending.lastEvent || event);
      }, 320);
    }
  }

  function onTreePointerMove(event) {
    const pending = treePointer;
    if (pending && pending.pointerId === event.pointerId) {
      pending.lastEvent = event;
      const dx = event.clientX - pending.startX;
      const dy = event.clientY - pending.startY;
      if (pending.pointerType === "touch" && pending.timer) {
        if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
          global.clearTimeout(pending.timer);
          pending.timer = 0;
          pending.scrolled = true;
        } else if (Math.hypot(dx, dy) > 8) {
          beginTreeDrag(pending, event);
        }
      } else if (!pending.timer && Math.hypot(dx, dy) >= 5) {
        beginTreeDrag(pending, event);
      }
    }
    if (treePointer && treePointer.pointerId !== event.pointerId) return;
    if (treePointer && treePointer.scrolled) {
      const tree = byId("tree");
      if (tree) {
        tree.scrollTop = Math.max(0, treePointer.scrollTop - (event.clientY - treePointer.startY));
        if (event.cancelable) event.preventDefault();
        treePointer.moved = true;
      }
      return;
    }
    if (!treeDrag || treeDrag.pointerId !== event.pointerId) return;
    if (event.cancelable) event.preventDefault();
    treeDrag.clientX = event.clientX;
    treeDrag.clientY = event.clientY;
    positionTreeGhost(treeDrag);
    updateTreeDropAt(treeDrag);
    ensureTreeAutoScroll();
  }

  function onTreePointerUp(event) {
    if (treePointer && treePointer.pointerId === event.pointerId) {
      const pending = treePointer;
      if (pending.timer) global.clearTimeout(pending.timer);
      pending.timer = 0;
      if (pending.moved) S.suppressTreeClickUntil = Date.now() + 140;
      treePointer = null;
    }
    if (treeDrag && treeDrag.pointerId === event.pointerId) endTreePointer(false, event);
  }

  function onTreePointerCancel(event) {
    if ((treePointer && treePointer.pointerId === event.pointerId) ||
      (treeDrag && treeDrag.pointerId === event.pointerId)) {
      cancelTreeInteraction();
    }
  }

  function renderTree() {
    const tree = byId("tree");
    const project = activeProject();
    if (!tree || !project) return;
    tree.innerHTML = "";
    const readOnly = isReadOnly(project);

    const sel = ensureSelection(project);
    const collapsed = S.collapsed.get(project.id) || new Set();

    function makeRow(opts) {
      const labelText = labelOf(opts.label, L("Без названия"));
      const row = el("div", "tree-row" + (opts.active ? " is-active" : "") + (opts.child ? " tree-row--child" : ""));
      row.title = labelText;
      row.tabIndex = 0;
      row.setAttribute("role", "treeitem");
      if (opts.expanded !== undefined) row.setAttribute("aria-expanded", String(opts.expanded));

      if (opts.chev) {
        const chev = button("tree-chev", opts.chev, opts.chev === "−" ? L("Свернуть") : L("Развернуть"));
        chev.title = opts.chev === "−" ? L("Свернуть раздел") : L("Развернуть раздел");
        chev.setAttribute("aria-label", opts.chev === "−" ? L("Свернуть раздел") : L("Развернуть раздел"));
        chev.addEventListener("click", (event) => {
          event.stopPropagation();
          opts.onChev();
        });
        row.appendChild(chev);
      }

      row.appendChild(iconNode(opts.icon, opts.toneClass));
      row.appendChild(el("span", "tree-label", labelText));
      if (opts.count != null && opts.count > 0) row.appendChild(el("span", "tree-count", String(opts.count)));

      if (opts.add) {
        const add = button("tree-add", "+", opts.addTitle || L("Добавить"));
        add.title = opts.addTitle || L("Добавить");
        add.setAttribute("aria-label", opts.addTitle || L("Добавить"));
        add.addEventListener("click", (event) => {
          event.stopPropagation();
          opts.add(event);
        });
        row.appendChild(add);
      }

      row.addEventListener("click", (event) => {
        if (S && S.suppressTreeClickUntil && Date.now() < S.suppressTreeClickUntil) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        opts.onClick(event);
      });
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          opts.onClick();
        }
      });
      if (opts.nodeId) {
        row.dataset.nodeId = opts.nodeId;
        row.dataset.nodeType = opts.nodeType || "";
      }
      if (opts.dropSection) row.dataset.dropSection = opts.dropSection;
      if (opts.dropSheet) row.dataset.dropSheet = opts.dropSheet;
      if (opts.dropProject) row.dataset.dropProject = opts.dropProject;
      if (!readOnly && opts.draggable) {
        row.classList.add("is-draggable");
        row.addEventListener("pointerdown", (event) => startTreePointer(event, row, opts, project));
      }
      return row;
    }

    tree.appendChild(makeRow({
      icon: "project-c",
      label: project.title,
      nodeId: project.id,
      nodeType: "project",
      dropProject: "1",
      active: sel.type === "project",
      onClick: () => selectNode(project, { type: "project", id: project.id }),
      add: readOnly ? null : (event) => openNodeMenu(event.currentTarget, project, true),
      addTitle: L("Добавить в проект")
    }));

    function renderSheetRow(sheet, parentSection) {
      tree.appendChild(makeRow({
        icon: sheetIconName(sheet),
        toneClass: participantToneClass(sheet),
        label: sheet.title,
        nodeId: sheet.id,
        nodeType: "sheet",
        draggable: true,
        dropSheet: !sheet.kind || sheet.kind === "normal" ? sheet.id : "",
        child: Boolean(parentSection),
        active: sel.type === "sheet" && sel.id === sheet.id,
        onClick: () => selectNode(project, { type: "sheet", id: sheet.id })
      }));
    }

    for (const node of M.orderedNodesForDisplay(project)) {
      if (node.type === "section") {
        const cfg = M.sectionConfig(node);
        const sheets = (node.children || []).filter((c) => c.type === "sheet");
        const files = node.files || [];
        const isCollapsed = collapsed.has(node.id);
        tree.appendChild(makeRow({
          icon: cfg.icon,
          toneClass: node.kind === "storage" ? "storage-section-icon" : "",
          label: cfg.canSheets ? node.title : cfg.label,
          nodeId: node.id,
          nodeType: "section",
          draggable: node.kind !== "storage",
          dropSection: node.id,
          chev: isCollapsed ? "+" : "−",
          expanded: !isCollapsed,
          count: sheets.length + files.length,
          active: sel.type === "section" && sel.id === node.id,
          add: readOnly ? null : (event) => {
            if (cfg.canSheets) openSectionAddMenu(event.currentTarget, project, node.id, cfg.id);
            else chooseFilesForSection(project, node);
          },
          addTitle: cfg.canSheets
            ? L(node.kind === "storage" ? "Добавить в хранилище" : "Добавить в папку")
            : L("Добавить файл"),
          onClick: () => selectNode(project, { type: "section", id: node.id }),
          onChev: () => toggleCollapsed(project, node.id)
        }));
        if (!isCollapsed) {
          if (cfg.canSheets) {
            for (const sheet of sheets) renderSheetRow(sheet, node);
          }
          for (const file of files) {
            tree.appendChild(makeRow({
              icon: cfg.id === "book" ? "documents" : cfg.icon,
              label: file.name,
              child: true,
              onClick: () => selectNode(project, { type: "section", id: node.id })
            }));
          }
        }
      } else if (node.type === "sheet") {
        renderSheetRow(node, null);
      } else if (node.type === "special") {
        tree.appendChild(makeRow({
          icon: node.kind === "author" ? "author" : "general",
          label: node.kind === "author" ? L("Автор") : L("Общие данные"),
          active: sel.type === "special" && sel.id === node.id,
          onClick: () => selectNode(project, { type: "special", id: node.id })
        }));
      }
    }

    tree.appendChild(el("div", "tree-group-label", L("Служебное")));
    tree.appendChild(makeRow({
      icon: "journal",
      label: L("Журнал"),
      count: (project.log || []).length,
      active: sel.type === "journal",
      onClick: () => selectNode(project, { type: "journal", id: "journal" })
    }));

  }

  function toggleCollapsed(project, sectionId) {
    let set = S.collapsed.get(project.id);
    if (!set) {
      set = new Set();
      S.collapsed.set(project.id, set);
    }
    if (set.has(sectionId)) set.delete(sectionId);
    else set.add(sectionId);
    renderTree();
  }

  function ensureSelection(project) {
    const current = S.selection.get(project.id);
    if (!current) {
      const root = { type: "project", id: project.id };
      S.selection.set(project.id, root);
      return root;
    }
    if (current.type === "journal") return current;
    if (current.type !== "project") {
      const found = M.findNode(project, current.id);
      if (!found) {
        const root = { type: "project", id: project.id };
        S.selection.set(project.id, root);
        return root;
      }
    }
    return current;
  }

  function sameSelection(a, b) {
    return Boolean(a && b && a.type === b.type && a.id === b.id);
  }

  function selectionIsValid(project, selection) {
    if (!selection || !selection.type) return false;
    if (selection.type === "project") return selection.id === project.id;
    if (selection.type === "journal") return true;
    const found = M.findNode(project, selection.id);
    if (!found) return false;
    return !["section", "sheet", "special"].includes(found.node.type) || found.node.type === selection.type;
  }

  function projectNavHistory(project) {
    let stack = S.navHistory.get(project.id);
    if (!stack) {
      stack = [];
      S.navHistory.set(project.id, stack);
    }
    return stack;
  }

  function rememberSelection(project, selection) {
    if (!selection) return;
    const stack = projectNavHistory(project);
    const last = stack[stack.length - 1];
    if (sameSelection(last, selection)) return;
    stack.push({ type: selection.type, id: selection.id });
    if (stack.length > 50) stack.shift();
  }

  function selectionParent(project, selection) {
    if (!selection || selection.type === "project") return null;
    if (selection.type === "sheet") {
      const found = M.findNode(project, selection.id);
      if (found && found.parent) return { type: "section", id: found.parent.id };
      return { type: "project", id: project.id };
    }
    return { type: "project", id: project.id };
  }

  function revealSelection(project, selection) {
    if (!selection) return;
    const collapsed = S.collapsed.get(project.id);
    if (!collapsed) return;
    if (selection.type === "section") collapsed.delete(selection.id);
    if (selection.type === "sheet") {
      const found = M.findNode(project, selection.id);
      if (found && found.parent) collapsed.delete(found.parent.id);
    }
  }

  function navigateBack(project) {
    const stack = projectNavHistory(project);
    while (stack.length) {
      const target = stack.pop();
      if (!selectionIsValid(project, target)) continue;
      S.selection.set(project.id, target);
      revealSelection(project, target);
      renderTree();
      renderPane();
      return true;
    }
    renderPane();
    return false;
  }

  function navigateUp(project) {
    const current = ensureSelection(project);
    const parent = selectionParent(project, current);
    if (!parent) return false;
    rememberSelection(project, current);
    S.selection.set(project.id, parent);
    revealSelection(project, parent);
    renderTree();
    renderPane();
    return true;
  }

  function selectNode(project, selection) {
    const previous = S.selection.get(project.id);
    if (previous && !sameSelection(previous, selection)) rememberSelection(project, previous);
    S.selection.set(project.id, selection);
    renderTree();
    renderPane();
  }

  function addNode(kind, sectionId, sectionKind, storageKind) {
    const project = activeProject();
    if (!project) return;
    if (kind === "special" && M.findSpecial(project, sectionKind)) return;
    if (kind === "section" && sectionKind === "storage" &&
        M.findStorageSection(project, storageKind || "participants")) return;
    recordUndo(project, null);
    let node;
    if (kind === "section") {
      node = sectionKind === "storage"
        ? M.addStorageSection(project, storageKind)
        : M.addSection(project, sectionKind);
    } else if (kind === "special") {
      node = M.addSpecial(project, sectionKind);
    } else {
      node = kind === "biography" ? M.addBiographySheet(project, sectionId || null)
        : kind === "card" ? M.addCardSheet(project, sectionId || null)
        : kind === "protocol" ? M.addProtocolSheet(project, sectionId || null)
        : kind === "document" ? M.addDocumentSheet(project, sectionId || null)
        : M.addSheet(project, sectionId || null);
      if (sectionId) {
        const set = S.collapsed.get(project.id);
        if (set) set.delete(sectionId);
      }
    }
    if (!node) return;
    if (kind === "section" && isFileStorageSection(node)) {
      let set = S.collapsed.get(project.id);
      if (!set) {
        set = new Set();
        S.collapsed.set(project.id, set);
      }
      set.add(node.id);
    }
    if (kind === "section") addLog(project, L("добавлен раздел"), node.title);
    else if (kind === "special") addLog(project, L("добавлен особый лист"), node.title);
    else addLog(project, L(kind === "biography" ? "добавлен лист биографии"
      : kind === "protocol" ? "добавлен протокол"
      : kind === "document" ? "добавлен документ"
      : "добавлен лист"), node.title);
    rememberSelection(project, S.selection.get(project.id));
    S.selection.set(project.id, { type: node.type, id: node.id });
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
    setTimeout(() => {
      const input = document.querySelector("#pane .title-input");
      if (input) {
        input.focus();
        input.select();
      }
    }, 0);
  }

  function openSectionAddMenu(anchor, project, sectionId, profileId) {
    closeMenu();
    const menu = el("div", "editor-menu");
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", L(profileId === "participants" ? "Добавить в хранилище" : "Добавить в папку"));
    const addItem = (iconName, label, action) => {
      const item = button("", "");
      item.setAttribute("role", "menuitem");
      const ico = el("span", "mi");
      ico.innerHTML = I.svg(iconName);
      item.append(ico, document.createTextNode(label));
      item.addEventListener("click", () => {
        closeMenu();
        action();
      });
      menu.appendChild(item);
    };
    if (profileId === "participants") {
      addItem("biography", L("+ Биография"), () => addNode("biography", sectionId));
      addItem("card", "+ " + L("Карточка"), () => addNode("card", sectionId));
    } else {
      addItem("sheet", L("+ Лист"), () => addNode("sheet", sectionId));
      addItem("protocol", L("+ Протокол"), () => addNode("protocol", sectionId));
      addItem("document", L("+ Документ"), () => addNode("document", sectionId));
      addItem("pdf", "+ PDF", () => {
        const found = M.findNode(project, sectionId);
        if (found && found.node.type === "section") chooseFilesForSection(project, found.node);
      });
    }
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, rect.left)) + "px";
    menu.style.top = Math.max(8, Math.min(window.innerHeight - menu.offsetHeight - 8, rect.bottom + 4)) + "px";
    S.menu = menu;
  }

  function openNodeMenu(anchor, project, includeSheet) {
    closeMenu();
    const menu = el("div", "editor-menu");
    menu.setAttribute("role", "menu");
    function addItem(iconName, label, action) {
      const item = button("", "");
      const ico = el("span", "mi");
      ico.innerHTML = I.svg(iconName);
      item.append(ico, document.createTextNode(label));
      item.addEventListener("click", () => {
        closeMenu();
        action();
      });
      menu.appendChild(item);
    }
    if (includeSheet) {
      if (!M.findSpecial(project, "author")) {
        addItem("author", L("+ Автор"), () => addNode("special", null, "author"));
      }
      if (!M.findSpecial(project, "general")) {
        addItem("general", L("+ Общие данные"), () => addNode("special", null, "general"));
      }
    }
    addItem("folder", "+ " + L("Папка"), () => addNode("section", null, "book"));
    if (includeSheet) {
      addItem("sheet", L("+ Лист"), () => addNode("sheet", null));
      addItem("protocol", L("+ Протокол"), () => addNode("protocol", null));
      addItem("document", L("+ Документ"), () => addNode("document", null));
      addItem("pdf", "+ PDF", () => {
        const section = M.ensureSection(project, "documents");
        chooseFilesForSection(project, section, { selectSection: true });
      });
    }
    for (const kind of M.STORAGE_KIND_LIST) {
      if (M.findStorageSection(project, kind)) continue;
      const cfg = M.storageKind(kind);
      addItem(cfg.icon, "+ " + cfg.label, () => addNode("section", null, "storage", kind));
    }
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(window.innerWidth - menu.offsetWidth - 8, rect.left)) + "px";
    menu.style.top = Math.max(8, Math.min(window.innerHeight - menu.offsetHeight - 8, rect.bottom + 4)) + "px";
    S.menu = menu;
  }

  function closeMenu() {
    if (S && S.menu && S.menu.parentNode) S.menu.parentNode.removeChild(S.menu);
    if (S) S.menu = null;
  }

  /* ---------- содержимое справа ---------- */

  function buildPaneNav(project, selection) {
    const nav = el("div", "pane-nav");
    const stack = projectNavHistory(project);
    const back = button("pane-icon-btn", "", L("Назад"));
    back.innerHTML = I.svg("arrow-left");
    back.setAttribute("aria-label", L("Назад"));
    back.disabled = !stack.some((item) => selectionIsValid(project, item));
    back.addEventListener("click", () => navigateBack(project));
    const up = button("pane-icon-btn", "", L("На уровень выше"));
    up.innerHTML = I.svg("arrow-up");
    up.setAttribute("aria-label", L("На уровень выше"));
    up.disabled = !selectionParent(project, selection);
    up.addEventListener("click", () => navigateUp(project));
    nav.append(back, up);
    return nav;
  }

  function installPaneToolbar(pane, project) {
    const selection = ensureSelection(project);
    let toolbar = pane.querySelector(":scope > .book-toolbar, :scope > .protocol-toolbar");
    const created = !toolbar;
    if (!toolbar) {
      toolbar = el("div", "book-toolbar pane-toolbar--plain");
      const headers = [...pane.children].filter((node) =>
        node.matches(".pane-kicker, .pane-title, .bio-name, .title-input, h2"));
      const anchor = headers[headers.length - 1] || null;
      if (anchor) anchor.insertAdjacentElement("afterend", toolbar);
      else pane.insertBefore(toolbar, pane.firstChild);
    }
    const count = toolbar.querySelector(":scope > .book-count");
    const left = el("div", "pane-toolbar__left");
    toolbar.insertBefore(left, toolbar.firstChild);
    left.appendChild(buildPaneNav(project, selection));
    if (count) {
      left.append(el("span", "pane-toolbar__divider"), count);
    }
    if (created && selection.type === "sheet") {
      const found = M.findNode(project, selection.id);
      const kind = found && found.node ? found.node.kind : "";
      let actions = null;
      const toolbarActions = () => {
        if (!actions) {
          actions = el("div", "pane-toolbar__actions");
          toolbar.appendChild(actions);
        }
        return actions;
      };
      if (found && found.node.type === "sheet" &&
          !["card", "biography", "protocol", "document"].includes(kind)) {
        const print = button("btn pane-icon-btn pane-print-btn", "", L("Печать"));
        print.innerHTML = I.svg("print");
        print.setAttribute("aria-label", L("Печать"));
        print.addEventListener("click", () => printPlainSheet(project, found.node, found.parent));
        toolbarActions().appendChild(print);
      }
      if (found && found.node.type === "sheet" && !isReadOnly(project)) {
        const remove = nodeRemoveButton(project, found.node);
        if (remove) toolbarActions().appendChild(remove);
      }
    }
  }

  function renderPane() {
    const pane = byId("pane");
    const project = activeProject();
    if (!pane || !project) return;
    pane.innerHTML = "";
    delete pane.dataset.dropProject;
    delete pane.dataset.dropSection;
    delete pane.dataset.dropSheet;
    const sel = ensureSelection(project);

    if (isReadOnly(project)) {
      renderReadPane(pane, project);
    } else if (sel.type === "project") {
      renderProjectPane(pane, project);
    } else if (sel.type === "journal") {
      renderJournalPane(pane, project);
    } else if (sel.type === "special") {
      const found = M.findNode(project, sel.id);
      if (!found || found.node.type !== "special") {
        S.selection.set(project.id, { type: "project", id: project.id });
        renderTree();
        renderProjectPane(pane, project);
      } else {
        renderSpecialPane(pane, project, found.node);
      }
    } else if (sel.type === "section") {
      const found = M.findNode(project, sel.id);
      if (!found || found.node.type !== "section") {
        S.selection.set(project.id, { type: "project", id: project.id });
        renderTree();
        renderProjectPane(pane, project);
      } else {
        renderSectionPane(pane, project, found.node);
      }
    } else if (sel.type === "sheet") {
      const found = M.findNode(project, sel.id);
      if (!found || found.node.type !== "sheet") {
        S.selection.set(project.id, { type: "project", id: project.id });
        renderTree();
        renderProjectPane(pane, project);
      } else {
        renderSheetPane(pane, project, found.node, found.parent);
      }
    } else {
      renderProjectPane(pane, project);
    }
    installPaneToolbar(pane, project);
  }

  function renderReadText(parent, text) {
    const lines = String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n");
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) {
        i += 1;
        continue;
      }
      if (/^##\s+/.test(line)) {
        parent.appendChild(el("h3", "read-h", line.replace(/^##\s+/, "")));
        i += 1;
        continue;
      }
      if (/^>\s?/.test(line)) {
        const quote = el("blockquote", "read-quote");
        const textLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          textLines.push(lines[i].replace(/^>\s?/, ""));
          i += 1;
        }
        quote.appendChild(el("p", null, textLines.join("\n")));
        parent.appendChild(quote);
        continue;
      }
      if (/^-\s+/.test(line)) {
        const list = el("ul", "read-list");
        while (i < lines.length && /^-\s+/.test(lines[i])) {
          list.appendChild(el("li", null, lines[i].replace(/^-\s+/, "")));
          i += 1;
        }
        parent.appendChild(list);
        continue;
      }
      if (/^\|.*\|$/.test(line.trim()) && line.trim().slice(1, -1).includes("|")) {
        const cells = line.trim().slice(1, -1).split("|");
        const row = el("div", "protocol-columns read-columns");
        const count = Math.max(2, cells.length);
        row.classList.add("protocol-columns--" + Math.min(count, 8));
        if (count > 2) {
          row.classList.add("protocol-columns--grid");
          row.style.setProperty("--protocol-columns", String(count));
        }
        if (count >= 5) row.classList.add("protocol-columns--dense");
        for (const cell of cells) row.appendChild(el("div", "protocol-cell", cell.trim()));
        parent.appendChild(row);
        i += 1;
        continue;
      }
      const paragraph = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^##\s+/.test(lines[i]) &&
        !/^>\s?/.test(lines[i]) &&
        !/^-\s+/.test(lines[i]) &&
        !(/^\|.*\|$/.test(lines[i].trim()) && lines[i].trim().slice(1, -1).includes("|"))
      ) {
        paragraph.push(lines[i]);
        i += 1;
      }
      parent.appendChild(el("p", null, paragraph.join("\n")));
    }
  }

  function readUrl(url) {
    const value = String(url || "").trim();
    if (!value) return "";
    if (/^(https?:|mailto:)/i.test(value)) return value;
    if (value.startsWith("/") || value.startsWith("#") || value.startsWith("./") || value.startsWith("../")) return value;
    return "";
  }

  function readField(label, value) {
    const field = el("div", "field read-field");
    const content = value && typeof value === "object" && typeof value.nodeType === "number"
      ? value
      : el("div", "read-value", value == null || value === "" ? "—" : String(value));
    field.append(el("span", "field-label", label), content);
    return field;
  }

  function appendProjectMeta(pane, project) {
    const tpl = T.get(project.template);
    const meta = el("dl", "project-meta");
    const rows = [
      [L("Шаблон: "), tpl ? tpl.name : L("Проект")],
      [L("Язык оригинала: "), M.langLabel(project.originLang)],
      [L("Мин. версия редактора: "), M.normalizeEditorVersion(project.minEditorVersion)]
    ];
    for (const [label, value] of rows) {
      const row = el("div", "project-meta__row");
      row.append(el("dt", null, label), el("dd", null, value));
      meta.appendChild(row);
    }
    pane.appendChild(meta);
    if (isVersionLockedProject(project)) {
      pane.appendChild(el("p", "version-lock-note",
        L("Требуется редактор версии ") + M.normalizeEditorVersion(project.minEditorVersion) +
        L(". Проект открыт только для чтения.")));
    }
  }

  function renderProjectOverview(pane, project) {
    const overview = el("div", "project-overview");
    const readOnly = isReadOnly(project);

    const structureCard = el("section", "project-card project-structure");
    structureCard.appendChild(el("h3", "project-card__title", L("Структура проекта")));
    const folders = el("div", "project-folders");
    const sections = M.orderedSectionsForDisplay(project);
    if (!sections.length) folders.appendChild(el("p", "project-card__empty", L("В проекте пока нет папок.")));
    for (const node of sections) {
      const cfg = M.sectionConfig(node);
      const systemName = cfg.canSheets ? (node.title || L("Без названия")) : cfg.label;
      const count = (node.children || []).length + (node.files || []).length;
      const row = button("project-folder");
      row.title = systemName;
      const ico = el("span", "project-folder__icon");
      ico.innerHTML = I.svg(cfg.icon);
      row.append(ico, el("span", "project-folder__name", systemName), el("span", "project-folder__count", String(count)));
      row.addEventListener("click", () => selectNode(project, { type: "section", id: node.id }));
      folders.appendChild(row);
    }
    structureCard.appendChild(folders);
    overview.appendChild(structureCard);

    const translationCard = el("section", "project-card project-translations");
    translationCard.appendChild(el("h3", "project-card__title", L("Переводы проекта")));
    const summary = projectTranslationOverview(project);
    const totalHead = el("div", "translation-total__head");
    totalHead.append(el("span", null, L("Общий прогресс")), el("b", null, summary.percent + "%"));
    const totalMeter = el("div", "translation-meter translation-meter--total");
    const totalFill = el("i");
    totalFill.style.width = summary.percent + "%";
    totalMeter.appendChild(totalFill);
    translationCard.append(totalHead, totalMeter);

    const langList = el("div", "translation-list");
    for (const entry of [summary.origin].concat(summary.rows)) {
      const stats = entry.stats;
      const isOrigin = Boolean(entry.isOrigin);
      const row = el("div", "translation-row" + (stats.complete ? " is-complete" : "") + (isOrigin ? " is-origin" : ""));
      const head = el("div", "translation-row__head");
      const badgeText = stats.complete ? "✓ " + L("Готово") : stats.done ? L("В работе") : L("Не начат");
      const badge = el("span", "translation-badge " + (isOrigin ? "is-origin" : stats.complete ? "is-complete" : stats.done ? "is-progress" : "is-empty"));
      if (isOrigin) {
        const ico = el("span", "translation-badge__icon");
        ico.innerHTML = I.svg("origin");
        badge.append(ico, document.createTextNode(L("Язык оригинала")));
        badge.title = L("Язык оригинала");
      } else badge.textContent = badgeText;
      head.append(el("span", "translation-row__name", entry.label), el("span", "translation-row__percent", stats.percent + "%"), badge);
      if (!readOnly && !isOrigin && !stats.complete && stats.total > 0) {
        const run = button("translation-run", S.translationRunning ? L("Перевожу…") : L("Перевести"));
        run.disabled = Boolean(S.translationRunning);
        run.title = L("Перевести на ") + entry.label;
        run.setAttribute("aria-label", run.title);
        run.addEventListener("click", () => translateProjectLanguages([entry.code]));
        head.appendChild(run);
      }
      const meter = el("div", "translation-meter");
      const fill = el("i");
      fill.style.width = stats.percent + "%";
      meter.appendChild(fill);
      row.append(head, meter);
      langList.appendChild(row);
    }
    translationCard.appendChild(langList);
    if (!readOnly) {
      const foot = el("div", "project-translation-foot");
      const allDone = summary.rows.every((entry) => entry.stats.complete);
      const translateAll = button("btn btn--primary btn--small", S.translationRunning ? L("Перевожу…") : L("Перевести всё"));
      translateAll.disabled = Boolean(S.translationRunning) || allDone || summary.total === 0;
      translateAll.addEventListener("click", () => translateProjectLanguages(null));
      foot.appendChild(translateAll);
      foot.appendChild(el("span", "project-translation-note", L("Машинный перевод. Проверьте текст.")));
      translationCard.appendChild(foot);
      const status = el("p", "project-translation-status");
      status.id = "projectTranslationStatus";
      if (S.translationRunning) status.textContent = L("Перевожу…");
      translationCard.appendChild(status);
    }
    overview.appendChild(translationCard);
    pane.appendChild(overview);
  }

  function renderReadProjectPane(pane, project) {
    pane.appendChild(el("div", "pane-kicker", L("Проект")));
    pane.appendChild(el("h2", "pane-title", displayTitle(project.title) || L("Без названия")));
    appendProjectMeta(pane, project);
    renderProjectOverview(pane, project);
    appendExportAction(pane, project);
  }

  function renderReadSpecialPane(pane, project, node) {
    const isAuthor = node.kind === "author";
    const data = node.data || {};
    const origin = sheetOriginLang(node, project);
    const language = M.hasLang(S.uiLang) ? S.uiLang : origin;
    const tr = language !== origin && node.translations ? (node.translations[language] || {}) : {};
    const text = (key) => translatedOr(data[key], tr[key]);
    pane.appendChild(el("div", "pane-kicker", L("Особый лист")));
    pane.appendChild(el("h2", "pane-title", isAuthor ? L("Автор") : L("Общие данные")));
    const form = el("div", "form read-form");
    if (isAuthor) {
      form.appendChild(readField(L("Ник или имя"), data.name));
      form.appendChild(readField(L("Почта"), data.email));
      form.appendChild(readField(L("Телефон"), data.phone));
      form.appendChild(readField(L("Согласие"), data.consent ? L("Да") : L("Нет")));
    } else {
      const category = M.CATEGORIES.find((item) => item.key === data.cat);
      const level = M.LEVELS.find((item) => Number(item.value) === Number(data.level));
      const coords = data.lat == null && data.lon == null
        ? ""
        : [data.lat == null ? "—" : data.lat, data.lon == null ? "—" : data.lon].join(", ");
      form.appendChild(readField(L("Заголовок"), text("title")));
      form.appendChild(readField(L("Рубрика"), category ? category.label : "—"));
      form.appendChild(readField(L("Значимость"), level ? level.label : "—"));
      form.appendChild(readField(L("Дата события"), data.eventDate));
      form.appendChild(readField(L("Место"), text("place")));
      form.appendChild(readField(L("Координаты"), coords));
      form.appendChild(readField(L("Анонс"), text("excerpt")));
      const body = el("div", "read-text");
      renderReadText(body, text("body"));
      form.appendChild(readField(L("Текст «Общих данных»"), body));
      form.appendChild(readField(L("Последствия"), text("consequences")));
      form.appendChild(readField(L("Источник"), text("source")));
    }
    pane.appendChild(form);
  }

  function renderFileSectionPane(pane, project, section, readOnly) {
    const cfg = M.sectionConfig(section);
    pane.appendChild(el("div", "pane-kicker", L("Хранилище")));
    pane.appendChild(el("h2", "pane-title storage-title", cfg.label));
    const files = section.files || [];
    const toolbar = el("div", "book-toolbar");
    const count = el("div", "book-count", L("Файлов: ") + files.length);
    toolbar.appendChild(count);
    const mode = sectionViewMode(section.id, cfg.id === "photo" ? "grid" : "table");
    const tools = el("div", "book-tools");
    const body = el("div", "file-body");
    function drawFiles() {
      const query = sectionQuery(section.id);
      const filtered = query.trim() ? files.filter((file) => matchesSearchText(file.name || "", query)) : files;
      count.textContent = searchCountLabel(filtered.length, files.length, query, L("Файлов: ") + files.length);
      body.replaceChildren();
      if (files.length && !filtered.length) {
        body.appendChild(renderSearchEmpty());
        return;
      }
      if (mode !== "table" && !readOnly) {
        const addRow = el("div", "book-tiles book-tiles--add");
        addRow.appendChild(addCardForSection(project, section));
        body.appendChild(addRow);
      }
      const cards = renderFileCards(project, section, mode, filtered);
      if (cards) {
        if (mode === "table" && !readOnly) cards.prepend(addFileListAddRow(project, section));
        body.appendChild(cards);
      } else if (!readOnly) {
        if (mode === "table") {
          const list = el("div", "file-list");
          list.appendChild(addFileListAddRow(project, section));
          body.appendChild(list);
        }
      } else {
        body.appendChild(el("p", "pane-hint", emptyFilesHint(cfg.id)));
      }
    }
    if (!readOnly) tools.appendChild(nodeRemoveButton(project, section));
    tools.append(
      sectionSearchInput(section, drawFiles),
      sectionViewSwitch(section, mode, L("Плитка") + " / " + L("Таблица"))
    );
    toolbar.appendChild(tools);
    pane.appendChild(toolbar);
    pane.appendChild(body);
    drawFiles();
  }

  function renderReadSectionPane(pane, project, section) {
    if (M.sectionConfig(section).canSheets) {
      renderBookSectionPane(pane, project, section);
      return;
    }
    renderFileSectionPane(pane, project, section, true);
  }

  function biographyPortrait(project, bio) {
    const id = bio && bio.portraitFileId;
    if (!id) return null;
    const found = M.findFile(project, id);
    return found && found.section && M.sectionConfig(found.section).id === "photo" ? found : null;
  }

  function renderBiographyLinks(pane, sheet, record) {
    if (!(sheet.links || []).length) return;
    const links = el("div", "read-links bio-links");
    links.appendChild(el("h3", null, L("Источники и материалы")));
    const list = el("ul", "read-link-list");
    for (const link of sheet.links) {
      const href = readUrl(link.url);
      const linkTitle = translatedLinkTitle(link, record);
      const item = el("li");
      if (href) {
        const anchor = el("a", null, linkTitle || link.url || href);
        anchor.href = href;
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
        item.appendChild(anchor);
        if (linkTitle && link.url) item.appendChild(el("span", "read-url", link.url));
      } else {
        item.appendChild(el("span", "read-url", (linkTitle || "") + (linkTitle && link.url ? " · " : "") + (link.url || "")));
      }
      list.appendChild(item);
    }
    links.appendChild(list);
    pane.appendChild(links);
  }

  function renderReadBiographyPane(pane, project, sheet, parentSection) {
    const bio = sheet.bio || {};
    const readRecord = sheetReadTranslation(project, sheet).record;
    const bioTr = readRecord.bio || {};
    const bioText = (key) => translatedOr(bio[key], bioTr[key]);
    pane.appendChild(el("div", "pane-kicker bio-kicker", sheetPaneKicker(sheet, parentSection, L("Биография"))));
    pane.appendChild(el("h2", "bio-name", translatedOr(displayTitle(sheet.title), readRecord.title) || L("Без названия")));

    const layout = el("div", "bio-layout");
    const aside = el("aside", "bio-aside");
    const portrait = biographyPortrait(project, bio);
    const figure = el("figure", "bio-portrait");
    const frame = el("div", "bio-portrait__frame");
    if (portrait) {
      const img = el("img");
      img.alt = (sheet.title ? sheet.title + ". " : "") + L("Портрет");
      frame.appendChild(img);
      applyPhotoSources(img, project, portrait.file, "(max-width: 900px) 80vw, 280px").catch(() => {
        if (img.isConnected) frame.textContent = L("Фото не найдено");
      });
      attachFilePreview(frame, project, portrait.file);
    } else {
      frame.classList.add("bio-portrait__frame--empty");
      const icon = el("span", "bio-portrait__empty-icon");
      icon.innerHTML = I.svg("biography");
      frame.append(icon, el("span", "bio-portrait__empty-text", L("Портрет не добавлен")));
    }
    figure.appendChild(frame);
    if (portrait && String(bioText("portraitCaption") || "").trim()) {
      figure.appendChild(el("figcaption", "bio-portrait__caption", bioText("portraitCaption")));
    }
    aside.appendChild(figure);
    layout.appendChild(aside);

    const main = el("div", "bio-main");
    if (String(bioText("role") || "").trim()) main.appendChild(el("div", "bio-role", bioText("role")));
    if (String(bioText("summary") || "").trim()) {
      const lead = el("p", "bio-lead", bioText("summary"));
      main.appendChild(lead);
    }
    const factDefs = [
      ["Дата рождения", "birthDate", "date"], ["Дата смерти", "deathDate", "date"],
      ["Возраст на дату смерти", "ageAtDeath", "age"],
      ["Место рождения", "birthPlace"], ["Рост", "height", "height"], ["Статус", "status"]
    ];
    const facts = el("dl", "bio-facts");
    for (const [label, key, format] of factDefs) {
      const value = format === "age"
        ? biographyAgeText(bio)
        : String(format === "date" || format === "height" ? (bio[key] || "") : bioText(key)).trim();
      if (!value) continue;
      const shown = format === "date" ? formatBiographyDate(value) : format === "height" ? formatBiographyHeight(value) : value;
      const item = el("div", "bio-fact bio-fact--" + key + (key === "ageAtDeath" ? " bio-fact--wide" : ""));
      item.append(el("dt", null, L(label)), el("dd", null, shown));
      facts.appendChild(item);
    }
    if (facts.childNodes.length) main.appendChild(facts);

    for (const key of BIO_STORY_KEYS) {
      const value = String(bioText(key) || "").trim();
      if (!value) continue;
      const def = BIO_TEXT_DEFS.find((item) => item.key === key);
      const section = el("section", "bio-section bio-section--" + key);
      section.appendChild(el("h3", null, L(def ? def.label : key)));
      const text = el("div", "bio-section__text read-text");
      renderReadText(text, value);
      section.appendChild(text);
      main.appendChild(section);
    }
    if (!main.childNodes.length) main.appendChild(el("p", "pane-hint", L("Биография пока не заполнена.")));
    layout.appendChild(main);
    pane.appendChild(layout);
    renderBiographyLinks(pane, sheet, readRecord);
  }

  function renderReadCardPane(pane, project, sheet, parentSection) {
    const card = sheet.card || {};
    const readRecord = sheetReadTranslation(project, sheet).record;
    const cardTr = readRecord.card || {};
    pane.appendChild(el("div", "pane-kicker", sheetPaneKicker(sheet, parentSection, L("Карточка"))));
    pane.appendChild(el("h2", "bio-name", translatedOr(displayTitle(sheet.title), readRecord.title) || L("Без названия")));
    const main = el("div", "bio-main participant-card");
    const facts = el("dl", "bio-facts");
    for (const [label, key, value] of [
      ["Возраст", "age", cardAgeText(card)],
      ["Статус в деле", "status", String(translatedOr(card.status, cardTr.status) || "").trim()],
      ["Должность", "position", String(translatedOr(card.position, cardTr.position) || "").trim()],
      ["Роль", "role", String(translatedOr(card.role, cardTr.role) || "").trim()]
    ]) {
      if (!value) continue;
      const item = el("div", "bio-fact bio-fact--" + key + (key === "position" || key === "role" ? " bio-fact--wide" : ""));
      item.append(el("dt", null, L(label)), el("dd", null, value));
      facts.appendChild(item);
    }
    if (facts.childNodes.length) main.appendChild(facts);
    else main.appendChild(el("p", "pane-hint", L("Карточка пока не заполнена.")));
    pane.appendChild(main);
  }

  function renderReadSheetPane(pane, project, sheet, parentSection) {
    if (sheet.kind === "biography") {
      renderReadBiographyPane(pane, project, sheet, parentSection);
      return;
    }
    if (sheet.kind === "card") {
      renderReadCardPane(pane, project, sheet, parentSection);
      return;
    }
    if (sheet.kind === "protocol") {
      renderReadProtocolPane(pane, project, sheet, parentSection);
      return;
    }
    if (sheet.kind === "document") {
      renderReadDocumentPane(pane, project, sheet, parentSection);
      return;
    }
    const readRecord = sheetReadTranslation(project, sheet).record;
    pane.appendChild(el("div", "pane-kicker", parentSection ? L("Лист · ") + displayTitle(parentSection.title) : L("Лист")));
    pane.appendChild(el("h2", "pane-title", translatedOr(displayTitle(sheet.title), readRecord.title) || L("Без названия")));

    let hasContent = false;
    for (const block of (sheet.blocks || [])) {
      if (block.type === "images") {
        hasContent = true;
        const items = block.items || [];
        if (!items.length) {
          pane.appendChild(el("div", "empty-block", L("Фото пока нет.")));
          continue;
        }
        const isPair = block.layout === "pair" && items.length >= 2;
        const grid = el("div", "images " + (isPair ? "is-pair" : "is-single"));
        items.forEach((item, index) => {
          const figure = el("figure", "photo read-photo");
          const thumb = el("div", "thumb");
          const found = M.findFile(project, item.fileId);
          if (found) {
            const img = el("img");
            img.alt = found.file.name || L("Фото");
            thumb.appendChild(img);
            applyPhotoSources(img, project, found.file, isPair
              ? "(max-width: 900px) 50vw, 400px"
              : "(max-width: 900px) 100vw, 820px")
              .catch(() => { if (img.isConnected) thumb.textContent = L("Фото не найдено"); });
            attachFilePreview(thumb, project, found.file);
          } else {
            thumb.textContent = L("Фото не найдено");
          }
          figure.appendChild(thumb);
          const caption = translatedOr(item.caption, readRecord.captions ? readRecord.captions[block.id + ":" + index] : "");
          if (caption) figure.appendChild(el("figcaption", "read-caption", caption));
          grid.appendChild(figure);
        });
        pane.appendChild(grid);
        continue;
      }
      const text = translatedOr(block.text, readRecord.blocks ? readRecord.blocks[block.id] : "");
      if (!String(text || "").trim()) continue;
      hasContent = true;
      const textWrap = el("div", "read-text");
      renderReadText(textWrap, text);
      pane.appendChild(textWrap);
    }

    if (!(sheet.links || []).length && !hasContent) {
      pane.appendChild(el("p", "pane-hint", L("На листе пока нет блоков.")));
    }

    if ((sheet.links || []).length) {
      hasContent = true;
      const links = el("div", "read-links");
      links.appendChild(el("h3", null, L("Ссылки")));
      const list = el("ul", "read-link-list");
      for (const link of sheet.links) {
        const href = readUrl(link.url);
        const linkTitle = translatedLinkTitle(link, readRecord);
        const item = el("li");
        if (href) {
          const anchor = el("a", null, linkTitle || link.url || href);
          anchor.href = href;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          item.appendChild(anchor);
          if (linkTitle && link.url) item.appendChild(el("span", "read-url", link.url));
        } else {
          item.appendChild(el("span", "read-url", (linkTitle || "") + (linkTitle && link.url ? " · " : "") + (link.url || "")));
        }
        list.appendChild(item);
      }
      links.appendChild(list);
      pane.appendChild(links);
    }
  }

  function renderReadPane(pane, project) {
    const sel = ensureSelection(project);
    if (sel.type === "journal") {
      renderJournalPane(pane, project);
      return;
    }
    if (sel.type === "special") {
      const found = M.findNode(project, sel.id);
      if (found && found.node.type === "special") {
        renderReadSpecialPane(pane, project, found.node);
        return;
      }
    }
    if (sel.type === "section") {
      const found = M.findNode(project, sel.id);
      if (found && found.node.type === "section") {
        renderReadSectionPane(pane, project, found.node);
        return;
      }
    }
    if (sel.type === "sheet") {
      const found = M.findNode(project, sel.id);
      if (found && found.node.type === "sheet") {
        renderReadSheetPane(pane, project, found.node, found.parent);
        return;
      }
    }
    renderReadProjectPane(pane, project);
  }

  function renderJournalPane(pane, project) {
    pane.appendChild(el("div", "pane-kicker", L("Служебное")));
    pane.appendChild(el("h2", "pane-title", L("Журнал")));
    const log = Array.isArray(project.log) ? project.log.slice().reverse() : [];
    if (!log.length) {
      pane.appendChild(el("p", "pane-hint", L("Журнал пока пуст.")));
      return;
    }
    const head = el("div", "journal-head");
    for (const label of ["Когда", "Кто", "Действие", "Подробности"]) head.appendChild(el("span", null, L(label)));
    pane.appendChild(head);
    const list = el("ul", "journal-list");
    for (const entry of log) {
      const li = el("li");
      li.append(
        el("time", null, formatDate(entry.at)),
        el("b", null, L(entry.who || L("система"))),
        el("span", null, L(entry.action || "")),
        el("span", null, entry.detail || "")
      );
      list.appendChild(li);
    }
    pane.appendChild(list);
  }

  function renderSpecialPane(pane, project, node) {
    const isAuthor = node.kind === "author";
    const data = node.data = node.data || {};
    pane.appendChild(el("div", "pane-kicker", L("Особый лист")));
    pane.appendChild(el("h2", "pane-title", isAuthor ? L("Автор") : L("Общие данные")));
    if (isAuthor) {
      pane.appendChild(el("p", "pane-hint", L("Служебные данные — видны только редакции, читателю не показываются.")));
    } else {
      pane.appendChild(el("div", "pane-meta",
        L("Язык оригинала: ") + M.langLabel(project.originLang) + L(" · выбран при создании и не меняется")));
    }

    const form = el("div", "form");

    function addField(labelText, control, hint) {
      const field = el("div", "field");
      const label = el("label", "field-label", labelText);
      if (!control.id) control.id = U.uid("fld");
      label.htmlFor = control.id;
      field.append(label, control);
      if (hint) field.appendChild(el("span", "field-hint", hint));
      form.appendChild(field);
    }

    function textField(labelText, key, type, hint, placeholder) {
      const input = el("input", "form-input");
      input.type = type || "text";
      input.value = data[key] == null ? "" : data[key];
      if (placeholder) input.placeholder = placeholder;
      input.addEventListener("input", () => {
        recordUndo(project, "special:" + node.id + ":" + key);
        data[key] = input.value;
        markDirty(project);
      });
      addField(labelText, input, hint);
    }

    function selectField(labelText, key, options, numeric, hint) {
      const select = el("select", "form-select");
      for (const [value, label] of options) {
        const opt = el("option", null, label);
        opt.value = String(value);
        select.appendChild(opt);
      }
      select.value = String(data[key] == null ? "" : data[key]);
      select.addEventListener("change", () => {
        recordUndo(project, "special:" + node.id + ":" + key);
        data[key] = numeric ? Number(select.value) : select.value;
        markDirty(project);
      });
      addField(labelText, select, hint);
    }

    function textAreaField(labelText, key, hint) {
      const area = el("textarea", "form-textarea");
      area.value = data[key] == null ? "" : data[key];
      area.addEventListener("input", () => {
        recordUndo(project, "special:" + node.id + ":" + key);
        data[key] = area.value;
        markDirty(project);
      });
      addField(labelText, area, hint);
    }

    if (isAuthor) {
      textField(L("Ник или имя"), "name");
      textField(L("Почта"), "email", "email", L("обязательно — иначе не будет связи с автором"), "name@example.com");
      textField(L("Телефон"), "phone", "text", L("по желанию"));
      /* @site-only:begin */
      const box = el("input");
      box.type = "checkbox";
      box.checked = Boolean(data.consent);
      box.addEventListener("change", () => {
        recordUndo(project, "special:" + node.id + ":consent");
        data.consent = box.checked;
        markDirty(project);
      });
      const check = el("label", "check-row");
      check.append(box, el("span", null, L("Согласен на публикацию материалов и обработку данных")));
      const field = el("div", "field");
      const label = el("label", "field-label", L("Согласие"));
      label.htmlFor = box.id = U.uid("fld");
      field.append(label, check);
      field.appendChild(el("span", "field-hint", L("Без согласия дело можно собрать, но нельзя опубликовать.")));
      form.appendChild(field);
      /* @site-only:end */
    } else {
      const lang = M.langLabel(project.originLang);
      textField(L("Заголовок"), "title", "text", L("на языке «") + lang + "»");
      selectField(L("Рубрика"), "cat", [["", "—"]].concat(M.CATEGORIES.map((c) => [c.key, c.label])), false);
      selectField(L("Значимость"), "level", M.LEVELS.map((l) => [l.value, l.label]), true);
      textField(L("Дата события"), "eventDate", "date");
      textField(L("Место"), "place");

      const coords = el("div", "coords");
      const lat = el("input", "form-input");
      lat.type = "number";
      lat.step = "any";
      lat.placeholder = L("Широта");
      lat.value = data.lat == null ? "" : data.lat;
      lat.setAttribute("aria-label", L("Широта"));
      lat.addEventListener("input", () => {
        recordUndo(project, "special:" + node.id + ":lat");
        data.lat = lat.value === "" ? null : Number(lat.value);
        markDirty(project);
      });
      const lon = el("input", "form-input");
      lon.type = "number";
      lon.step = "any";
      lon.placeholder = L("Долгота");
      lon.value = data.lon == null ? "" : data.lon;
      lon.setAttribute("aria-label", L("Долгота"));
      lon.addEventListener("input", () => {
        recordUndo(project, "special:" + node.id + ":lon");
        data.lon = lon.value === "" ? null : Number(lon.value);
        markDirty(project);
      });
      coords.append(lat, lon);
      addField(L("Координаты"), coords, L("Широта и долгота, WGS 84"));

      textField(L("Анонс"), "excerpt");
      textAreaField(L("Текст «Общих данных»"), "body", L("Абзацы разделяются пустой строкой."));
      textField(L("Последствия"), "consequences");
      textField(L("Источник"), "source");
    }

    pane.appendChild(form);
    if (!isAuthor) {
      const translateRow = el("div", "add-row translate-row");
      const translateBtn = button("", L("Перевести лист"));
      translateBtn.addEventListener("click", () => openSheetTranslateModal(project, node));
      translateRow.appendChild(translateBtn);
      const translatedLangs = Object.keys(node.translations || {}).filter((code) => code !== project.originLang && M.hasLang(code));
      if (translatedLangs.length) {
        translateRow.appendChild(el("span", "translate-existing",
          L("Переводы: ") + translatedLangs.map((code) => M.langLabel(code)).join(", ")));
      }
      pane.appendChild(translateRow);
    }
  }

  function appendExportAction(pane, project) {
    const actions = el("div", "pane-actions");
    const exportBtn = button("btn", L("Скачать .unk"));
    /* @site-only:begin */
    const legacyBtn = button("btn", L("Скачать .zip для сайта"));
    legacyBtn.title = L("Старый формат дела (case.json) для загрузки на сайт");
    /* @site-only:end */
    const exportMsg = el("p", "pane-hint", "");
    exportBtn.addEventListener("click", async () => {
      exportBtn.disabled = true;
      exportBtn.textContent = L("Собираю .unk…");
      exportMsg.textContent = "";
      try {
        const result = await K.exportProject(project, S.storage);
        downloadBytes(result.bytes, exportFileName(project));
        exportMsg.textContent = L("Файл сохранён.");
      } catch (err) {
        exportMsg.textContent = String(err && err.message || err);
      } finally {
        exportBtn.disabled = false;
        exportBtn.textContent = L("Скачать .unk");
      }
    });
    /* @site-only:begin */
    legacyBtn.addEventListener("click", async () => {
      legacyBtn.disabled = true;
      legacyBtn.textContent = L("Собираю .zip…");
      exportMsg.textContent = "";
      try {
        const result = await K.exportLegacyProject(project, S.storage);
        downloadBytes(result.bytes, exportFileName(project, ".zip"));
        exportMsg.textContent = L("Файл для сайта сохранён.");
      } catch (err) {
        exportMsg.textContent = String(err && err.message || err);
      } finally {
        legacyBtn.disabled = false;
        legacyBtn.textContent = L("Скачать .zip для сайта");
      }
    });
    /* @site-only:end */
    actions.append(exportBtn);
    /* @site-only:begin */
    actions.append(legacyBtn);
    /* @site-only:end */
    pane.appendChild(actions);
    pane.appendChild(exportMsg);
  }

  function renderProjectPane(pane, project) {
    pane.dataset.dropProject = "1";
    pane.appendChild(el("div", "pane-kicker", L("Проект")));
    const title = el("input", "title-input");
    title.value = displayTitle(project.title) || "";
    title.placeholder = L("Название проекта");
    title.setAttribute("aria-label", L("Название проекта"));
    title.addEventListener("input", () => {
      recordUndo(project, "project:title");
      project.title = title.value;
      markDirty(project);
      renderHeader();
      renderBar();
      renderTree();
    });

    pane.appendChild(title);
    appendProjectMeta(pane, project);
    renderProjectOverview(pane, project);
    appendExportAction(pane, project);
  }

  function uploadLabel(kind) {
    switch (kind) {
      case "photo": return L("Добавить фото");
      case "audio": return L("Добавить аудио");
      case "video": return L("Добавить видео");
      case "documents": return L("Добавить документы");
      case "scans": return L("Загрузить скан");
      case "tray": return L("Добавить файлы");
      default: return L("Прикрепить PDF");
    }
  }

  function emptyFilesHint(kind) {
    switch (kind) {
      case "photo": return L("Фото пока нет. Оригиналы и уменьшенные копии сохранятся здесь.");
      case "audio": return L("Аудиофайлов пока нет.");
      case "video": return L("Видеофайлов пока нет.");
      case "documents": return L("Документов пока нет.");
      case "scans": return L("Скана пока нет.");
      case "tray": return L("В лоток можно складывать любые файлы с компьютера.");
      default: return L("Прикреплённых PDF пока нет.");
    }
  }

  function renderFileCards(project, section, mode, sourceFiles) {
    const cfg = M.sectionConfig(section);
    const files = Array.isArray(sourceFiles) ? sourceFiles : (section.files || []);
    const readOnly = isReadOnly(project);
    if (!files.length) return null;
    const view = mode === "table" ? "table" : "grid";
    const imageFiles = files.filter((file) => previewKind(file) === "image");
    const galleryNav = (file) => {
      if (imageFiles.length < 2 || previewKind(file) !== "image") return null;
      return { files: imageFiles, index: imageFiles.indexOf(file) };
    };

    if (view === "grid" && (cfg.id === "photo" || cfg.id === "scans")) {
      const grid = el("div", "photo-grid");
      for (const file of files) {
        const card = el("div", "photo-card");
        const thumb = el("div", "thumb");
        const img = el("img");
        img.alt = file.name || L("Фото");
        img.loading = "lazy";
        img.decoding = "async";
        thumb.appendChild(img);
        applyPhotoSources(img, project, file, "(max-width: 700px) 50vw, (max-width: 1000px) 33vw, 240px")
          .catch(() => { if (img.isConnected) thumb.textContent = L("Фото не найдено"); });
        const meta = el("div", "meta");
        meta.append(el("span", "pname", file.name || L("Фото")), el("span", "psize", U.formatSize(file.size)));
        card.append(thumb, meta);
        if (!readOnly) {
          const remove = button("photo-remove", "×", L("Удалить файл"));
          remove.setAttribute("aria-label", L("Удалить файл «") + (file.name || L("Фото")) + "»");
          remove.addEventListener("click", (event) => {
            event.stopPropagation();
            deleteFile(project, section, file);
          });
          card.appendChild(remove);
        }
        attachFilePreview(card, project, file, galleryNav(file));
        grid.appendChild(card);
      }
      return grid;
    }

    if (view === "grid") {
      const grid = el("div", "file-tiles");
      for (const file of files) {
        const tile = el("div", "file-tile");
        const ico = el("span", "file-tile__icon");
        ico.innerHTML = I.svg(cfg.icon);
        tile.append(ico, el("span", "file-tile__name", file.name || L("Файл")), el("span", "file-tile__size", U.formatSize(file.size)));
        if (!readOnly) {
          const remove = button("photo-remove", "×", L("Удалить файл"));
          remove.setAttribute("aria-label", L("Удалить файл «") + (file.name || L("Файл")) + "»");
          remove.addEventListener("click", (event) => {
            event.stopPropagation();
            deleteFile(project, section, file);
          });
          tile.appendChild(remove);
        }
        attachFilePreview(tile, project, file, galleryNav(file));
        grid.appendChild(tile);
      }
      return grid;
    }

    const list = el("div", "file-list");
    for (const file of files) {
      const row = el("div", "file-row-card");
      const ico = el("span", "ico");
      ico.innerHTML = I.svg(cfg.id === "book" ? "documents" : cfg.icon);
      row.append(ico, el("span", "fname", file.name || L("Файл")), el("span", "fsize", U.formatSize(file.size)));
      if (!readOnly) {
        const remove = button("file-delete", "×", L("Удалить файл"));
        remove.setAttribute("aria-label", L("Удалить файл «") + (file.name || L("Файл")) + "»");
        remove.addEventListener("click", (event) => {
          event.stopPropagation();
          deleteFile(project, section, file);
        });
        row.appendChild(remove);
      }
      attachFilePreview(row, project, file, galleryNav(file));
      list.appendChild(row);
    }
    return list;
  }

  function sectionViewMode(sectionId, fallback) {
    if (S && S.sectionViews && (S.sectionViews.get(sectionId) === "table" || S.sectionViews.get(sectionId) === "grid")) {
      return S.sectionViews.get(sectionId);
    }
    try {
      const saved = JSON.parse(global.localStorage.getItem("unk-editor-section-views") || "{}");
      if (saved && (saved[sectionId] === "table" || saved[sectionId] === "grid")) {
        if (S && S.sectionViews) S.sectionViews.set(sectionId, saved[sectionId]);
        return saved[sectionId];
      }
    } catch (err) { /* настройка вида необязательна */ }
    return fallback === "table" ? "table" : "grid";
  }

  function setSectionViewMode(sectionId, mode) {
    if (!S) return;
    if (!S.sectionViews) S.sectionViews = new Map();
    S.sectionViews.set(sectionId, mode);
    try {
      const saved = JSON.parse(global.localStorage.getItem("unk-editor-section-views") || "{}");
      saved[sectionId] = mode;
      global.localStorage.setItem("unk-editor-section-views", JSON.stringify(saved));
    } catch (err) { /* вид сохраняется и в памяти */ }
  }

  function sectionViewSwitch(section, mode, ariaLabel) {
    const viewSwitch = el("div", "section-view-switch");
    viewSwitch.setAttribute("role", "group");
    viewSwitch.setAttribute("aria-label", ariaLabel);
    [["grid", L("Плитка"), "grid"], ["table", L("Таблица"), "table"]].forEach(([key, label, iconName]) => {
      const viewBtn = button("section-view-btn" + (mode === key ? " is-active" : ""));
      viewBtn.type = "button";
      viewBtn.setAttribute("aria-pressed", mode === key ? "true" : "false");
      const icon = el("span", "section-view-btn__icon");
      icon.innerHTML = I.svg(iconName);
      viewBtn.append(icon, el("span", null, label));
      viewBtn.addEventListener("click", () => {
        if (mode === key) return;
        setSectionViewMode(section.id, key);
        renderPane();
      });
      viewSwitch.appendChild(viewBtn);
    });
    return viewSwitch;
  }

  function bookSheetType(sheet) {
    if (sheet.kind === "biography") return L("Биография");
    if (sheet.kind === "card") return L("Карточка");
    if (sheet.kind === "protocol") return L("Протокол");
    if (sheet.kind === "document") return L("Документ");
    return L("Текст");
  }

  function renderBookTiles(project, sheets) {
    const grid = el("div", "book-tiles");
    sheets.forEach((sheet, index) => {
      const toneClass = participantToneClass(sheet);
      const card = button("book-tile" + (sheet.kind === "biography" ? " book-tile--biography" : "") +
        (toneClass ? " " + toneClass : ""));
      card.type = "button";
      card.setAttribute("aria-label", (displayTitle(sheet.title) || L("Без названия")) + " · " + bookSheetType(sheet));
      const top = el("div", "book-tile__top");
      const icon = el("span", "book-tile__icon" + (toneClass ? " " + toneClass : ""));
      icon.innerHTML = I.svg(sheetIconName(sheet));
      const idCode = participantId(sheet);
      top.append(icon, el("span", "book-tile__num", idCode ? "ID " + idCode : String(index + 1).padStart(2, "0")));
      card.appendChild(top);
      card.appendChild(el("div", "book-tile__title", displayTitle(sheet.title) || L("Без названия")));
      card.appendChild(el("div", "book-tile__type", bookSheetType(sheet)));
      card.addEventListener("click", () => selectNode(project, { type: "sheet", id: sheet.id }));
      grid.appendChild(card);
    });
    return grid;
  }

  function triggerSectionAdd(anchor, project, section) {
    const cfg = M.sectionConfig(section);
    if (cfg.canSheets) openSectionAddMenu(anchor, project, section.id, cfg.id);
    else chooseFilesForSection(project, section);
  }

  function addCardForSection(project, section) {
    const cfg = M.sectionConfig(section);
    const card = button("book-tile book-tile--add");
    card.type = "button";
    const title = cfg.canSheets ? L("Добавить") : uploadLabel(cfg.id);
    const kindLabel = cfg.canSheets
      ? L(cfg.id === "participants" ? "Биография или карточка" : "Лист, протокол или документ")
      : cfg.label;
    card.setAttribute("aria-label", title + " · " + kindLabel);
    const top = el("div", "book-tile__top");
    const icon = el("span", "book-tile__icon");
    icon.innerHTML = I.svg("plus");
    top.appendChild(icon);
    card.appendChild(top);
    card.appendChild(el("div", "book-tile__title", title));
    card.appendChild(el("div", "book-tile__type", kindLabel));
    card.addEventListener("click", (event) => {
      event.stopPropagation();
      triggerSectionAdd(card, project, section);
    });
    return card;
  }

  function addBookTableAddRow(project, section) {
    const row = el("tr", "book-table__add-row");
    const cell = el("td");
    cell.colSpan = 3;
    const add = button("book-table__add-btn");
    add.type = "button";
    const icon = el("span", "book-table__icon");
    icon.innerHTML = I.svg("plus");
    add.append(icon, el("span", "book-table__title", L("Добавить")));
    add.addEventListener("click", (event) => {
      event.stopPropagation();
      triggerSectionAdd(add, project, section);
    });
    cell.appendChild(add);
    row.appendChild(cell);
    return row;
  }

  function addFileListAddRow(project, section) {
    const cfg = M.sectionConfig(section);
    const row = button("file-row-card file-add-row");
    row.type = "button";
    const icon = el("span", "ico");
    icon.innerHTML = I.svg("plus");
    row.append(icon, el("span", "fname", uploadLabel(cfg.id)));
    row.addEventListener("click", (event) => {
      event.stopPropagation();
      chooseFilesForSection(project, section);
    });
    return row;
  }

  function renderBookTable(project, sheets, section) {
    const wrap = el("div", "book-table-wrap");
    const table = el("table", "book-table");
    const thead = el("thead");
    const hrow = el("tr");
    [["#", "book-table__num"], [L("Название листа"), "book-table__name"], [L("Тип"), "book-table__type"]].forEach(([label, cls]) => {
      const th = el("th", cls, label);
      th.scope = "col";
      hrow.appendChild(th);
    });
    thead.appendChild(hrow);
    table.appendChild(thead);
    const tbody = el("tbody");
    if (section && !isReadOnly(project)) tbody.appendChild(addBookTableAddRow(project, section));
    sheets.forEach((sheet, index) => {
      const toneClass = participantToneClass(sheet);
      const row = el("tr", "book-table__row" + (toneClass ? " " + toneClass : ""));
      row.tabIndex = 0;
      row.dataset.sheetId = sheet.id;
      const idCode = participantId(sheet);
      row.appendChild(el("td", "book-table__num", idCode ? "ID " + idCode : String(index + 1).padStart(2, "0")));
      const name = el("td", "book-table__name");
      const nameWrap = el("span", "book-table__name-wrap");
      const icon = el("span", "book-table__icon" + (toneClass ? " " + toneClass : ""));
      icon.innerHTML = I.svg(sheetIconName(sheet));
      nameWrap.append(icon, el("span", "book-table__title", displayTitle(sheet.title) || L("Без названия")));
      name.appendChild(nameWrap);
      row.appendChild(name);
      row.appendChild(el("td", "book-table__type", bookSheetType(sheet)));
      const open = () => selectNode(project, { type: "sheet", id: sheet.id });
      row.addEventListener("click", open);
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          open();
        }
      });
      tbody.appendChild(row);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function renderBookSectionPane(pane, project, section) {
    const readOnly = isReadOnly(project);
    const isStorage = section.kind === "storage";
    const cfg = M.sectionConfig(section);
    const sheets = (section.children || []).filter((child) => child.type === "sheet");
    const files = section.files || [];
    if (!readOnly) pane.dataset.dropSection = section.id;
    pane.appendChild(el("div", "pane-kicker", L(isStorage ? "Хранилище" : "Папка")));
    if (readOnly || isStorage) {
      pane.appendChild(el("h2", "pane-title book-title", displayTitle(section.title) || L("Без названия")));
    } else {
      const title = el("input", "title-input book-title-input");
      title.value = displayTitle(section.title) || "";
      title.placeholder = L("Название раздела");
      title.setAttribute("aria-label", L("Название раздела"));
      title.addEventListener("input", () => {
        recordUndo(project, "section:" + section.id + ":title");
        section.title = title.value;
        markDirty(project);
        renderTree();
      });
      pane.appendChild(title);
    }

    const toolbar = el("div", "book-toolbar");
    const count = el("div", "book-count", L("Листов: ") + sheets.length);
    toolbar.appendChild(count);
    const tools = el("div", "book-tools");
    const mode = sectionViewMode(section.id);
    const body = el("div", "book-body");
    function drawSheets() {
      const query = sectionQuery(section.id);
      const filtered = query.trim() ? sheets.filter((sheet) => matchesSearchText(sheetSearchText(sheet), query)) : sheets;
      count.textContent = searchCountLabel(filtered.length, sheets.length, query, L("Листов: ") + sheets.length);
      body.replaceChildren();
      if (sheets.length && !filtered.length) {
        body.appendChild(renderSearchEmpty());
        return;
      }
      if (!sheets.length && readOnly) {
        const empty = el("div", "book-empty");
        const icon = el("span", "book-empty__icon");
        icon.innerHTML = I.svg(isStorage ? cfg.icon : "folder");
        empty.appendChild(icon);
        empty.appendChild(el("div", "book-empty__title", L(isStorage ? "В хранилище пока нет листов" : "В папке пока нет листов")));
        empty.appendChild(el("p", "book-empty__hint", L("Здесь появятся листы, когда автор их добавит.")));
        body.appendChild(empty);
        return;
      }
      if (mode === "table") {
        body.appendChild(renderBookTable(project, filtered, section));
        return;
      }
      if (!readOnly) {
        const addRow = el("div", "book-tiles book-tiles--add");
        addRow.appendChild(addCardForSection(project, section));
        body.appendChild(addRow);
      }
      if (filtered.length) body.appendChild(renderBookTiles(project, filtered));
    }
    if (!readOnly) tools.appendChild(nodeRemoveButton(project, section));
    tools.append(
      sectionSearchInput(section, drawSheets),
      sectionViewSwitch(section, mode, L(isStorage ? "Вид содержимого хранилища" : "Вид содержимого папки"))
    );
    toolbar.appendChild(tools);
    pane.appendChild(toolbar);
    pane.appendChild(body);
    drawSheets();
    if (files.length) {
      pane.appendChild(el("div", "book-files-title", L("Прикреплённые файлы") + " · " + files.length));
      const cards = renderFileCards(project, section, "table", files);
      if (cards) pane.appendChild(cards);
    }
  }

  function renderSectionPane(pane, project, section) {
    if (M.sectionConfig(section).canSheets) {
      renderBookSectionPane(pane, project, section);
      return;
    }
    pane.dataset.dropSection = section.id;
    renderFileSectionPane(pane, project, section, false);
  }

  function insertAtLineStart(textarea, prefix, onChange) {
    const start = textarea.selectionStart;
    const value = textarea.value;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    textarea.value = value.slice(0, lineStart) + prefix + value.slice(lineStart);
    const pos = start + prefix.length;
    textarea.selectionStart = textarea.selectionEnd = pos;
    onChange();
  }

  function chooseBiographyPortrait(project, sheet) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = M.storageKind("photo").accept;
    input.style.display = "none";
    document.body.appendChild(input);
    input.addEventListener("change", async () => {
      const files = Array.from(input.files || []);
      input.remove();
      if (!files.length) return;
      const file = files[0];
      if (!M.isFileAllowed("photo", file)) {
        global.alert(rejectedMessage({ kind: "storage", storageKind: "photo" }, [file]));
        return;
      }
      recordUndo(project, null);
      const section = M.ensurePhotoSection(project);
      try {
        const record = await uploadOneFile(project, section, file);
        section.files = section.files || [];
        section.files.push(record);
        sheet.bio = sheet.bio || {};
        sheet.bio.portraitFileId = record.id;
        addLog(project, L("загружен портрет"), record.name || "");
        markDirty(project);
        renderTree();
        renderPane();
        renderHeader();
      } catch (err) {
        global.alert(L("Не удалось загрузить файл «") + file.name + "».");
      }
    });
    input.addEventListener("cancel", () => input.remove());
    input.click();
  }

  function renderBiographyEditorPane(pane, project, sheet, parentSection) {
    sheet.bio = M.normalizeBio(sheet.bio);
    const bio = sheet.bio;
    pane.appendChild(el("div", "pane-kicker", sheetPaneKicker(sheet, parentSection, L("Биография"))));
    const title = el("input", "title-input bio-title-input");
    title.value = displayTitle(sheet.title) || "";
    title.placeholder = L("Фамилия Имя Отчество");
    title.setAttribute("aria-label", L("Полное имя"));
    title.addEventListener("input", () => {
      recordUndo(project, "sheet:" + sheet.id + ":title");
      sheet.title = title.value;
      markDirty(project);
      renderTree();
    });
    pane.appendChild(title);
    function bindBioField(control, key) {
      control.addEventListener("input", () => {
        recordUndo(project, "bio:" + sheet.id + ":" + key);
        sheet.bio[key] = control.value;
        markDirty(project);
      });
      if (key === "status" || key === "position" || key === "role") {
        control.addEventListener("blur", () => {
          const normalized = M.capitalizeParticipantText(control.value);
          if (normalized === control.value) return;
          control.value = normalized;
          sheet.bio[key] = normalized;
          markDirty(project);
        });
      }
    }

    function bioField(key, placeholder, rows) {
      const def = BIO_TEXT_DEFS.find((item) => item.key === key);
      const wrap = el("div", "bio-field bio-field--" + key);
      const label = el("label", "bio-field__label", L(def ? def.label : key));
      let control;
      let holder = null;
      if (def && def.multiline) {
        control = el("textarea", "form-textarea bio-textarea bio-textarea--" + key);
        if (rows) control.rows = rows;
      } else if (key === "birthDate" || key === "deathDate") {
        control = el("input", "form-input bio-input bio-date-input");
        control.type = "date";
      } else if (key === "height") {
        control = el("input", "form-input bio-input bio-height-number");
        control.type = "number";
        control.min = "0";
        control.max = "300";
        control.step = "0.1";
        control.inputMode = "decimal";
        holder = el("div", "bio-height-control");
        holder.append(control, el("span", "bio-height-unit", L("см")));
      } else {
        control = el("input", "form-input bio-input");
        control.type = "text";
      }
      control.id = U.uid("biofld");
      label.htmlFor = control.id;
      control.value = bio[key] || "";
      if (placeholder) control.placeholder = placeholder;
      bindBioField(control, key);
      wrap.append(label, holder || control);
      return wrap;
    }

    const editor = el("div", "bio-editor");
    const aside = el("aside", "bio-editor__portrait");
    aside.appendChild(el("div", "bio-editor__eyebrow", L("Портрет")));
    const portrait = biographyPortrait(project, bio);
    if (portrait) {
      const frame = el("div", "bio-portrait__frame bio-portrait__frame--edit");
      const img = el("img");
      img.alt = (sheet.title ? sheet.title + ". " : "") + L("Портрет");
      frame.appendChild(img);
      applyPhotoSources(img, project, portrait.file, "(max-width: 900px) 80vw, 280px").catch(() => {
        if (img.isConnected) frame.textContent = L("Фото не найдено");
      });
      attachFilePreview(frame, project, portrait.file);
      aside.appendChild(frame);
    } else {
      const add = button("bio-portrait__frame bio-portrait__frame--empty bio-portrait__empty-btn");
      const icon = el("span", "bio-portrait__empty-icon");
      icon.innerHTML = I.svg("biography");
      add.append(icon, el("span", "bio-portrait__empty-text", L("Добавить портрет")));
      add.setAttribute("aria-label", L("Добавить портрет"));
      add.addEventListener("click", () => chooseBiographyPortrait(project, sheet));
      aside.appendChild(add);
    }
    const actions = el("div", "bio-portrait__actions");
    const upload = button("bio-portrait-btn", portrait ? L("Заменить портрет") : L("Загрузить портрет"));
    upload.addEventListener("click", () => chooseBiographyPortrait(project, sheet));
    const pick = button("bio-portrait-btn", L("Из фотоматериалов"));
    pick.addEventListener("click", () => openPhotoPicker(project, (file) => {
      recordUndo(project, null);
      sheet.bio = sheet.bio || {};
      sheet.bio.portraitFileId = file.id;
      addLog(project, L("выбран портрет"), file.name || "");
      markDirty(project);
      renderTree();
      renderPane();
      renderHeader();
    }));
    actions.append(upload, pick);
    if (portrait) {
      const remove = button("bio-portrait-btn bio-portrait-btn--quiet", L("Убрать"));
      remove.addEventListener("click", () => {
        recordUndo(project, null);
        sheet.bio = sheet.bio || {};
        sheet.bio.portraitFileId = "";
        addLog(project, L("удалён портрет из биографии"), "");
        markDirty(project);
        renderTree();
        renderPane();
        renderHeader();
      });
      actions.appendChild(remove);
    }
    aside.appendChild(actions);
    const captionLabel = el("label", "bio-field__label bio-caption-label", L("Подпись к портрету"));
    const caption = el("textarea", "form-textarea bio-caption-input");
    caption.id = U.uid("biofld");
    captionLabel.htmlFor = caption.id;
    caption.rows = 3;
    caption.value = bio.portraitCaption || "";
    caption.placeholder = L("Кто изображён, дата, автор и лицензия");
    bindBioField(caption, "portraitCaption");
    aside.append(captionLabel, caption);
    editor.appendChild(aside);

    const main = el("div", "bio-editor__main");
    const facts = el("section", "bio-edit-card");
    facts.appendChild(el("div", "bio-edit-card__title", L("Карточка досье")));
    const grid = el("div", "bio-edit-grid");
    const categoryWrap = el("div", "bio-field bio-field--category");
    const categoryLabel = el("label", "bio-field__label", L("Категория"));
    const category = el("select", "form-select bio-input");
    category.id = U.uid("biocat");
    categoryLabel.htmlFor = category.id;
    for (const [value, label] of [
      ["", "Без категории"], ["victim", "Потерпевший"], ["witness", "Свидетель"],
      ["official", "Следователь / эксперт"], ["accused", "Обвиняемый"]
    ]) {
      const option = el("option", null, L(label));
      option.value = value;
      category.appendChild(option);
    }
    category.value = bio.category || "";
    category.addEventListener("change", () => {
      recordUndo(project, "bio:" + sheet.id + ":category");
      sheet.bio.category = category.value;
      markDirty(project);
      renderTree();
    });
    categoryWrap.append(categoryLabel, category);
    grid.append(
      categoryWrap,
      bioField("role", L("Например: исследователь, автор открытия")),
      bioField("birthDate"),
      bioField("deathDate"),
      bioField("birthPlace", L("Город, область, страна")),
      bioField("height"),
      bioField("status", L("Например: жив, погиб, неизвестно"))
    );
    facts.appendChild(grid);
    main.appendChild(facts);

    const story = el("section", "bio-edit-card bio-edit-story");
    story.appendChild(el("div", "bio-edit-card__title", L("Биография")));
    story.appendChild(bioField("summary", L("Два-три предложения: кто этот человек и чем известен."), 3));
    for (const key of BIO_STORY_KEYS) story.appendChild(bioField(key, "", key === "uncertain" ? 3 : 5));
    main.appendChild(story);
    editor.appendChild(main);
    pane.appendChild(editor);

    const links = el("div", "links bio-links");
    links.appendChild(el("h3", null, L("Источники и материалы")));
    (sheet.links || []).forEach((link, index) => {
      const row = el("div", "link-row");
      const titleInput = el("input", "link-title");
      titleInput.value = link.title || "";
      titleInput.placeholder = L("Название");
      titleInput.setAttribute("aria-label", L("Название ссылки"));
      titleInput.addEventListener("input", () => {
        recordUndo(project, "sheet:" + sheet.id + ":link:" + link.id + ":title");
        link.title = titleInput.value;
        markDirty(project);
      });
      const urlInput = el("input", "link-url");
      urlInput.value = link.url || "";
      urlInput.placeholder = "https://…";
      urlInput.setAttribute("aria-label", L("Адрес ссылки"));
      urlInput.addEventListener("input", () => {
        recordUndo(project, "sheet:" + sheet.id + ":link:" + link.id + ":url");
        link.url = urlInput.value;
        markDirty(project);
      });
      const remove = button("link-remove", "×", L("Удалить ссылку"));
      remove.setAttribute("aria-label", L("Удалить ссылку"));
      remove.addEventListener("click", () => {
        recordUndo(project, null);
        sheet.links.splice(index, 1);
        addLog(project, L("удалена ссылка"), link.title || link.url || "");
        markDirty(project);
        renderTree();
        renderPane();
      });
      row.append(titleInput, urlInput, remove);
      links.appendChild(row);
    });
    const addLink = button("add-link", L("+ Ссылка"));
    addLink.addEventListener("click", () => {
      recordUndo(project, null);
      sheet.links = sheet.links || [];
      sheet.links.push(M.createLink());
      addLog(project, L("добавлена ссылка"), "");
      markDirty(project);
      renderTree();
      renderPane();
    });
    links.appendChild(addLink);
    pane.appendChild(links);

    const translateRow = el("div", "add-row translate-row");
    const translateBtn = button("", L("Перевести лист"));
    translateBtn.addEventListener("click", () => openSheetTranslateModal(project, sheet));
    translateRow.appendChild(translateBtn);
    const translatedLangs = Object.keys(sheet.translations || {}).filter((code) => code !== project.originLang && M.hasLang(code));
    if (translatedLangs.length) {
      translateRow.appendChild(el("span", "translate-existing",
        L("Переводы: ") + translatedLangs.map((code) => M.langLabel(code)).join(", ")));
    }
    pane.appendChild(translateRow);
  }

  function renderCardEditorPane(pane, project, sheet, parentSection) {
    sheet.card = M.normalizeCard(sheet.card);
    const card = sheet.card;
    pane.appendChild(el("div", "pane-kicker", sheetPaneKicker(sheet, parentSection, L("Карточка"))));
    const title = el("input", "title-input bio-title-input");
    title.value = displayTitle(sheet.title) || "";
    title.placeholder = L("Фамилия Имя Отчество");
    title.setAttribute("aria-label", L("Полное имя"));
    title.addEventListener("input", () => {
      recordUndo(project, "sheet:" + sheet.id + ":title");
      sheet.title = title.value;
      markDirty(project);
      renderTree();
    });
    pane.appendChild(title);

    let birthYearControl = null;
    let agePreviewValue = null;

    function updateAgePreview() {
      if (!agePreviewValue) return;
      const text = cardAgeText(sheet.card);
      agePreviewValue.textContent = text || L("Не рассчитан: укажите дату или год рождения и дату первого допроса.");
      agePreviewValue.classList.toggle("is-empty", !text);
    }

    function syncBirthDateControls() {
      if (!birthYearControl) return;
      if (sheet.card.birthDate) {
        sheet.card.birthYear = sheet.card.birthDate.slice(0, 4);
        birthYearControl.value = sheet.card.birthYear;
        birthYearControl.disabled = true;
      } else {
        birthYearControl.disabled = false;
      }
    }

    function bindCardField(control, key) {
      control.addEventListener("input", () => {
        recordUndo(project, "card:" + sheet.id + ":" + key);
        if (key === "birthYear") {
          const digits = control.value.replace(/\D/g, "").slice(0, 4);
          if (control.value !== digits) control.value = digits;
          sheet.card.birthYear = digits;
          if (control.value.length === 4) sheet.card.birthYear = M.normalizeParticipantYear(digits);
        } else {
          sheet.card[key] = control.value;
        }
        markDirty(project);
        if (key === "birthDate") syncBirthDateControls();
        updateAgePreview();
      });
      if (key === "birthYear") {
        control.addEventListener("blur", () => {
          const normalized = M.normalizeParticipantYear(control.value);
          control.value = normalized;
          sheet.card.birthYear = normalized;
          markDirty(project);
          updateAgePreview();
        });
      }
      if (key === "status" || key === "position" || key === "role") {
        control.addEventListener("blur", () => {
          const normalized = M.capitalizeParticipantText(control.value);
          if (normalized === control.value) return;
          control.value = normalized;
          sheet.card[key] = normalized;
          markDirty(project);
          updateAgePreview();
        });
      }
    }

    function cardField(key, label, multiline, type) {
      const wrap = el("div", "bio-field bio-field--" + key);
      const labelNode = el("label", "bio-field__label", L(label));
      let control;
      if (multiline) {
        control = el("textarea", "form-textarea bio-textarea");
        control.rows = 3;
      } else {
        control = el("input", "form-input bio-input");
        control.type = type === "date" ? "date" : "text";
        if (type === "date") control.classList.add("bio-date-input");
        if (key === "birthYear") {
          control.inputMode = "numeric";
          control.maxLength = 4;
          control.placeholder = "1924";
        }
      }
      control.id = U.uid("cardfld");
      labelNode.htmlFor = control.id;
      control.value = card[key] || "";
      if (key === "birthYear") birthYearControl = control;
      bindCardField(control, key);
      wrap.append(labelNode, control);
      return wrap;
    }

    const box = el("section", "bio-edit-card");
    box.appendChild(el("div", "bio-edit-card__title", L("Карточка досье")));
    const grid = el("div", "bio-edit-grid bio-edit-grid--card");
    grid.append(
      cardField("birthDate", "Дата рождения", false, "date"),
      cardField("birthYear", "Год рождения"),
      cardField("firstInterrogationDate", "Дата первого допроса", false, "date"),
      cardField("status", "Статус в деле")
    );

    const categoryWrap = el("div", "bio-field bio-field--category");
    const categoryLabel = el("label", "bio-field__label", L("Категория"));
    const category = el("select", "form-select bio-input");
    category.id = U.uid("cardcat");
    categoryLabel.htmlFor = category.id;
    for (const [value, label] of [
      ["", "Без категории"], ["victim", "Потерпевший"], ["witness", "Свидетель"],
      ["official", "Следователь / эксперт"], ["accused", "Обвиняемый"]
    ]) {
      const option = el("option", null, L(label));
      option.value = value;
      category.appendChild(option);
    }
    category.value = card.category || "";
    category.addEventListener("change", () => {
      recordUndo(project, "card:" + sheet.id + ":category");
      sheet.card.category = category.value;
      markDirty(project);
      renderTree();
    });
    categoryWrap.append(categoryLabel, category);
    grid.append(categoryWrap, cardField("position", "Должность"), cardField("role", "Роль", true));
    box.appendChild(grid);

    const agePreview = el("div", "participant-age-preview");
    agePreview.appendChild(el("div", "participant-age-preview__label", L("Возраст")));
    agePreviewValue = el("div", "participant-age-preview__value");
    agePreview.appendChild(agePreviewValue);
    box.appendChild(agePreview);
    box.appendChild(el("p", "bio-edit-hint participant-age-hint",
      L("Возраст считается автоматически: по полной дате рождения, а если её нет — по году. Дата расчёта — первый допрос.")));
    syncBirthDateControls();
    updateAgePreview();
    pane.appendChild(box);

    const translateRow = el("div", "add-row translate-row");
    const translateBtn = button("", L("Перевести лист"));
    translateBtn.addEventListener("click", () => openSheetTranslateModal(project, sheet));
    translateRow.appendChild(translateBtn);
    const translatedLangs = Object.keys(sheet.translations || {}).filter((code) => code !== project.originLang && M.hasLang(code));
    if (translatedLangs.length) {
      translateRow.appendChild(el("span", "translate-existing",
        L("Переводы: ") + translatedLangs.map((code) => M.langLabel(code)).join(", ")));
    }
    pane.appendChild(translateRow);
  }

  function protocolCurrentPage(sheet) {
    const pages = sheetPagesForUi(sheet);
    if (!pages.length) return -1;
    const raw = Number(S.protocolPage.get(sheet.id));
    const index = Number.isFinite(raw) ? Math.max(0, Math.min(pages.length - 1, Math.trunc(raw))) : 0;
    S.protocolPage.set(sheet.id, index);
    return index;
  }

  function protocolRatio(page) {
    const width = Number(page && page.scanWidth) || 0;
    const height = Number(page && page.scanHeight) || 0;
    return width > 0 && height > 0 ? width / height : 0.7071;
  }

  function protocolMissingSignContent(page) {
    const box = el("div", "protocol-missing-sign");
    box.appendChild(el("div", "protocol-missing-sign__circle", "!"));
    box.appendChild(el("div", "protocol-missing-sign__title", L("Лист отсутствует")));
    if (page && String(page.missingLabel || "").trim()) {
      box.appendChild(el("div", "protocol-missing-sign__label", page.missingLabel));
    }
    return box;
  }

  function protocolMissingCopyContent(page) {
    const box = el("div", "protocol-missing-copy");
    box.appendChild(el("div", "protocol-missing-copy__title", L("Лист отсутствует")));
    if (page && String(page.missingLabel || "").trim()) {
      box.appendChild(el("div", "protocol-missing-copy__label", page.missingLabel));
    }
    box.appendChild(el("p", "protocol-missing-copy__text",
      L("Этой страницы нет в источнике: скан и текст не сохранились. Протокол неполный.")));
    return box;
  }

  function scanPlaceholderText(page) {
    if (page && page.scanStatus === "pending") return L("Скан ожидается");
    if (page && page.scanStatus === "missing") return L("Скан отсутствует");
    return L("Скана пока нет.");
  }

  function protocolPageImage(project, page) {
    const scanPage = el("div", "protocol-page protocol-scan");
    if (pageIsMissing(page)) {
      scanPage.classList.add("protocol-scan--missing");
      scanPage.appendChild(protocolMissingSignContent(page));
      return scanPage;
    }
    const found = page && page.scanFileId ? M.findFile(project, page.scanFileId) : null;
    if (!found) {
      scanPage.appendChild(el("div", "protocol-empty", scanPlaceholderText(page)));
      return scanPage;
    }
    const img = el("img", "protocol-scan__img");
    img.alt = found.file.name || L("Скан");
    img.draggable = false;
    scanPage.appendChild(img);
    fileUrlFor(project.id, found.file.id, found.file.name)
      .then((url) => { if (img.isConnected) img.src = url; })
      .catch(() => { if (img.isConnected) scanPage.appendChild(el("div", "protocol-empty", L("Скан не найден."))); });
    attachFilePreview(scanPage, project, found.file);
    return scanPage;
  }

  function autoFitProtocolText(node) {
    if (!node) return;
    const fit = () => {
      if (!node.isConnected) return;
      let scale = 1;
      node.style.setProperty("--pf-font-scale", "1");
      let guard = 0;
      while (scale > 0.65 && node.scrollHeight > node.clientHeight + 1 && guard < 20) {
        scale -= 0.02;
        node.style.setProperty("--pf-font-scale", scale.toFixed(2));
        guard += 1;
      }
    };
    global.requestAnimationFrame(fit);
    global.setTimeout(fit, 70);
  }

  function appendProtocolInline(container, text) {
    const source = String(text == null ? "" : text);
    const pattern = /\[\[([\s\S]*?)\]\]|\{\{([\s\S]*?)\}\}/g;
    let lastIndex = 0;
    let match = null;
    while ((match = pattern.exec(source))) {
      if (match.index > lastIndex) container.appendChild(document.createTextNode(source.slice(lastIndex, match.index)));
      const printed = match[1] != null;
      container.appendChild(el("span", printed ? "protocol-run protocol-run--printed" : "protocol-run protocol-run--filled", printed ? match[1] : match[2]));
      lastIndex = pattern.lastIndex;
    }
    if (lastIndex < source.length) container.appendChild(document.createTextNode(source.slice(lastIndex)));
  }

  function renderProtocolText(container, text) {
    if (!container) return;
    container.textContent = "";
    const lines = String(text == null ? "" : text).replace(/\r\n?/g, "\n").split("\n");
    for (const rawLine of lines) {
      const line = rawLine.replace(/[ \t]+$/g, "");
      if (!line.trim()) {
        container.appendChild(el("div", "protocol-line protocol-line--gap"));
        continue;
      }
      if (/^#\s+/.test(line)) {
        const heading = el("div", "protocol-line protocol-heading protocol-heading--main");
        appendProtocolInline(heading, line.replace(/^#\s+/, "").trim());
        container.appendChild(heading);
        continue;
      }
      if (/^##\s+/.test(line)) {
        const heading = el("div", "protocol-line protocol-heading protocol-heading--sub");
        appendProtocolInline(heading, line.replace(/^#{1,2}\s+/, "").trim());
        container.appendChild(heading);
        continue;
      }
      if (/^###\s+/.test(line)) {
        const heading = el("div", "protocol-line protocol-heading protocol-heading--section");
        appendProtocolInline(heading, line.replace(/^#{1,3}\s+/, "").trim());
        container.appendChild(heading);
        continue;
      }
      if (/^_\s+/.test(line)) {
        const flush = el("div", "protocol-line protocol-line--flush");
        appendProtocolInline(flush, line.replace(/^_\s+/, "").trim());
        container.appendChild(flush);
        continue;
      }
      if (/^>\s+/.test(line)) {
        const right = el("div", "protocol-line protocol-line--right");
        appendProtocolInline(right, line.replace(/^>\s+/, "").trim());
        container.appendChild(right);
        continue;
      }
      if (/^\^\s+/.test(line)) {
        const center = el("div", "protocol-line protocol-line--center");
        appendProtocolInline(center, line.replace(/^\^\s+/, "").trim());
        container.appendChild(center);
        continue;
      }
      if (/^~\s+/.test(line)) {
        const note = el("div", "protocol-line protocol-line--note");
        appendProtocolInline(note, line.replace(/^~\s+/, "").trim());
        container.appendChild(note);
        continue;
      }
      if (/^\|.*\|$/.test(line) && line.slice(1, -1).includes("|")) {
        const cells = line.slice(1, -1).split("|");
        const row = el("div", "protocol-columns");
        const count = Math.max(2, cells.length);
        row.classList.add("protocol-columns--" + Math.min(count, 8));
        if (count > 2) {
          row.classList.add("protocol-columns--grid");
          row.style.setProperty("--protocol-columns", String(count));
        }
        if (count >= 5) row.classList.add("protocol-columns--dense");
        for (const cell of cells) {
          const column = el("div", "protocol-cell");
          appendProtocolInline(column, cell.trim());
          row.appendChild(column);
        }
        container.appendChild(row);
        continue;
      }
      const textLine = el("div", "protocol-line");
      appendProtocolInline(textLine, line);
      container.appendChild(textLine);
    }
  }

  function protocolFormTemplate(page) {
    const form = pageFormOf(page);
    if (!form || !NS.forms || typeof NS.forms.get !== "function") return null;
    const version = Math.max(1, Number(form.templateVersion) || 1);
    return NS.forms.get(form.templateId, version) || null;
  }

  function renderProtocolForm(project, sheet, page, language, options) {
    const opts = options || {};
    const template = protocolFormTemplate(page);
    if (!template) return el("div", "protocol-empty", L("Бланк не найден."));
    const origin = sheetOriginLang(sheet, project);
    const lang = M.hasLang(language) ? language : origin;
    const tr = lang !== origin && sheet.translations ? (sheet.translations[lang] || {}) : {};
    const form = el("div", "pf-form");
    form.classList.add("pf-form--" + lang);
    form.innerHTML = NS.forms.htmlFor(template, lang, origin);
    if (form.querySelector(".pf-continuation")) form.classList.add("pf-form--continuation");
    for (const node of form.querySelectorAll("[data-form-field]")) {
      const fieldId = node.getAttribute("data-form-field");
      const field = NS.forms.fieldFor(template, fieldId);
      const block = pageFieldBlockOf(sheet, page, fieldId);
      if (!block) {
        node.remove();
        continue;
      }
      let value = String(block.text || "");
      if (lang !== origin && tr.blocks) {
        const translated = String(tr.blocks[block.id] || "");
        if (translated.trim()) value = translated;
      }
      node.textContent = value;
      const label = field ? NS.forms.fieldLabelFor(template, fieldId, lang) : fieldId;
      if (opts.edit) {
        node.setAttribute("contenteditable", "true");
        node.setAttribute("spellcheck", "false");
        node.setAttribute("role", "textbox");
        node.setAttribute("aria-label", label);
        node.addEventListener("input", () => {
          recordUndo(project, "sheet:" + sheet.id + ":block:" + block.id + ":text");
          const value = field && field.multiline
            ? String(node.innerText || "").replace(/\r\n?/g, "\n")
            : node.textContent;
          block.text = value;
          markDirty(project);
          if (form.classList.contains("pf-form--continuation")) {
            global.requestAnimationFrame(() => stretchProtocolContinuation(form));
          }
        });
        node.addEventListener("keydown", (event) => {
          if (event.key === "Enter" && !(field && field.multiline)) event.preventDefault();
        });
        node.addEventListener("paste", (event) => {
          const data = event.clipboardData || global.clipboardData;
          if (!data) return;
          event.preventDefault();
          const text = data.getData("text/plain");
          if (global.document && global.document.execCommand) {
            global.document.execCommand("insertText", false,
              field && field.multiline ? text : text.replace(/\s*\n+\s*/g, " "));
          }
        });
      } else {
        node.setAttribute("aria-label", label);
      }
    }
    return form;
  }

  function protocolContinuationLineCount(ink) {
    const range = document.createRange();
    range.selectNodeContents(ink);
    const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
    const tops = [];
    for (const rect of rects) {
      const top = Math.round(rect.top * 2) / 2;
      if (!tops.some((value) => Math.abs(value - top) < 2)) tops.push(top);
    }
    return tops.length || 1;
  }

  function stretchProtocolContinuation(form) {
    if (!form || !form.classList.contains("pf-form--continuation")) return;
    const continuation = form.querySelector(".pf-continuation");
    const ink = continuation ? continuation.querySelector(".pf-continuation__ink") : null;
    if (!continuation || !ink || !continuation.clientHeight) return;
    const lines = protocolContinuationLineCount(ink);
    const fontSize = parseFloat(global.getComputedStyle(form).fontSize) || 14;
    const leading = continuation.classList.contains("pf-continuation--lead") ? 1.45 : 1.48;
    const minHeight = Math.max(fontSize * leading, 16);
    const maxHeight = Math.max(fontSize * 4.2, 56);
    const target = continuation.clientHeight * 0.98;
    let lineHeight = Math.min(maxHeight, Math.max(minHeight, target / lines));
    form.style.setProperty("--pf-cont-line-height", lineHeight.toFixed(2) + "px");
    let guard = 0;
    while (form.scrollHeight > form.clientHeight + 1 && lineHeight > minHeight && guard < 24) {
      lineHeight -= 1;
      form.style.setProperty("--pf-cont-line-height", lineHeight.toFixed(2) + "px");
      guard += 1;
    }
  }

  function autoFitProtocolForm(node) {
    if (!node) return;
    const fit = () => {
      if (!node.isConnected) return;
      let scale = 1;
      node.style.setProperty("--pf-font-scale", "1");
      let guard = 0;
      while (scale > 0.65 && node.scrollHeight > node.clientHeight + 1 && guard < 20) {
        scale -= 0.02;
        node.style.setProperty("--pf-font-scale", scale.toFixed(2));
        guard += 1;
      }
      stretchProtocolContinuation(node);
    };
    global.requestAnimationFrame(fit);
    global.setTimeout(fit, 70);
  }

  function refitProtocolPanes() {
    if (typeof document === "undefined") return;
    for (const form of document.querySelectorAll("#pane .protocol-form-page .pf-form")) autoFitProtocolForm(form);
    for (const body of document.querySelectorAll("#pane .protocol-read-text .protocol-text-body")) autoFitProtocolText(body);
  }

  async function printProtocolSheet(project, sheet, language) {
    const pages = sheetPagesForUi(sheet);
    const origin = sheetOriginLang(sheet, project);
    const lang = M.hasLang(language) ? language : origin;
    const tr = lang !== origin && sheet.translations ? (sheet.translations[lang] || {}) : {};
    let host = document.getElementById("protocolPrint");
    if (!host) {
      host = el("div", "protocol-print");
      host.id = "protocolPrint";
      document.body.appendChild(host);
    }
    host.innerHTML = "";
    const waiters = [];
    for (const page of pages) {
      const spread = el("section", "protocol-print-spread");
      spread.style.setProperty("--protocol-ratio", String(protocolRatio(page)));
      const scanPage = el("div", "protocol-page protocol-scan");
      const missingPage = pageIsMissing(page);
      if (missingPage) {
        scanPage.classList.add("protocol-scan--missing");
        scanPage.appendChild(protocolMissingSignContent(page));
      } else {
        const found = page.scanFileId ? M.findFile(project, page.scanFileId) : null;
        if (found) {
        try {
          const url = await fileUrlFor(project.id, found.file.id, found.file.name);
          const img = el("img", "protocol-scan__img");
          img.alt = found.file.name || L("Скан");
          img.src = url;
          scanPage.appendChild(img);
          waiters.push(new Promise((resolve) => {
            if (img.complete) { resolve(); return; }
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
            global.setTimeout(resolve, 1500);
          }));
        } catch (err) {
          scanPage.appendChild(el("div", "protocol-empty", L("Скан не найден.")));
        }
        } else {
          scanPage.appendChild(el("div", "protocol-empty", scanPlaceholderText(page)));
        }
      }
      const textPage = el("div", "protocol-page protocol-text");
      if (missingPage) {
        textPage.classList.add("protocol-text--missing");
        textPage.appendChild(protocolMissingCopyContent(page));
      } else if (pageFormOf(page)) {
        textPage.classList.add("protocol-form-page");
        textPage.appendChild(renderProtocolForm(project, sheet, page, lang));
      } else {
        const body = el("div", "protocol-text-body");
        const block = pageTextBlockOf(sheet, page);
        const original = block ? String(block.text || "") : "";
        const translated = lang !== origin && block && tr.blocks ? String(tr.blocks[block.id] || "") : "";
        renderProtocolText(body, translated.trim() ? translated : original);
        textPage.appendChild(body);
      }
      spread.append(scanPage, textPage);
      host.appendChild(spread);
    }
    await Promise.race([Promise.all(waiters), new Promise((resolve) => global.setTimeout(resolve, 1600))]);
    global.print();
  }

  async function printPlainSheet(project, sheet, parentSection) {
    const read = sheetReadTranslation(project, sheet);
    let host = document.getElementById("protocolPrint");
    if (!host) {
      host = el("div", "protocol-print");
      host.id = "protocolPrint";
      document.body.appendChild(host);
    }
    host.innerHTML = "";
    const article = el("article", "sheet-print");
    const kicker = parentSection ? L("Лист · ") + displayTitle(parentSection.title) : L("Лист");
    const title = translatedOr(displayTitle(sheet.title), read.record.title) || L("Без названия");
    article.append(
      el("div", "sheet-print__kicker", kicker),
      el("h1", "sheet-print__title", title)
    );
    const waiters = [];
    for (const block of (sheet.blocks || [])) {
      if (block.type === "images") {
        const items = block.items || [];
        if (!items.length) continue;
        const grid = el("div", "sheet-print__images" +
          (items.length === 2 && block.layout === "pair" ? " sheet-print__images--pair" : ""));
        for (let index = 0; index < items.length; index += 1) {
          const item = items[index];
          const found = M.findFile(project, item.fileId);
          const figure = el("figure", "sheet-print__figure");
          if (found) {
            try {
              const url = await fileUrlFor(project.id, found.file.id, found.file.name);
              const img = el("img", "sheet-print__image");
              img.alt = found.file.name || L("Фото");
              img.src = url;
              figure.appendChild(img);
              waiters.push(new Promise((resolve) => {
                if (img.complete) {
                  resolve();
                  return;
                }
                img.addEventListener("load", () => resolve(), { once: true });
                img.addEventListener("error", () => resolve(), { once: true });
                global.setTimeout(resolve, 1500);
              }));
            } catch (err) {
              figure.appendChild(el("div", "sheet-print__missing", L("Фото не найдено")));
            }
          } else {
            figure.appendChild(el("div", "sheet-print__missing", L("Фото не найдено")));
          }
          const caption = translatedOr(item.caption, read.record.captions
            ? read.record.captions[block.id + ":" + index]
            : "");
          if (caption) figure.appendChild(el("figcaption", "sheet-print__caption", caption));
          grid.appendChild(figure);
        }
        article.appendChild(grid);
        continue;
      }
      const text = translatedOr(block.text, read.record.blocks ? read.record.blocks[block.id] : "");
      if (!String(text || "").trim()) continue;
      const textWrap = el("div", "sheet-print__text read-text");
      renderReadText(textWrap, text);
      article.appendChild(textWrap);
    }
    if ((sheet.links || []).length) {
      const links = el("section", "sheet-print__links");
      links.appendChild(el("h2", null, L("Ссылки")));
      const list = el("ul");
      for (const link of sheet.links) {
        const href = readUrl(link.url);
        const linkTitle = translatedLinkTitle(link, read.record);
        const item = el("li");
        if (href) {
          const anchor = el("a", null, linkTitle || link.url || href);
          anchor.href = href;
          item.appendChild(anchor);
          if (linkTitle && link.url) item.appendChild(el("span", "sheet-print__url", " — " + link.url));
        } else {
          item.appendChild(el("span", null, (linkTitle || "") +
            (linkTitle && link.url ? " — " + link.url : (link.url || ""))));
        }
        list.appendChild(item);
      }
      links.appendChild(list);
      article.appendChild(links);
    }
    host.appendChild(article);
    await Promise.race([
      Promise.all(waiters),
      new Promise((resolve) => global.setTimeout(resolve, 1800))
    ]);
    global.print();
  }

  function openScanPicker(project, onPick) {
    const modal = el("div", "modal modal--narrow");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(el("h2", null, L("Выбрать скан")), el("p", null, L("Сканы документов проекта")));
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const scans = M.findScanFiles(project);
    if (!scans.length) {
      modal.appendChild(el("div", "modal-empty", L("В разделе «Сканы документов» пока нет сканов. Загрузите скан кнопкой «Загрузить скан».")));
    } else {
      const grid = el("div", "photo-picker");
      for (const row of scans) {
        const file = row.file;
        const choice = button("photo-choice");
        const thumb = el("span", "photo-choice__thumb");
        const img = el("img");
        img.alt = file.name || L("Скан");
        thumb.appendChild(img);
        applyPhotoSources(img, project, file, "(max-width: 900px) 50vw, 240px").catch(() => {});
        choice.append(thumb, el("span", "photo-choice__name", file.name || L("Скан")));
        choice.addEventListener("click", () => {
          closeModal();
          onPick(file);
        });
        grid.appendChild(choice);
      }
      modal.appendChild(grid);
    }
    showModal(modalOverlay(modal));
  }

  function pickProtocolScanFile() {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = M.storageKind("scans").accept;
      input.style.display = "none";
      document.body.appendChild(input);
      let settled = false;
      const settle = (file) => {
        if (settled) return;
        settled = true;
        input.remove();
        resolve(file || null);
      };
      input.addEventListener("change", () => settle(input.files && input.files[0]));
      input.addEventListener("cancel", () => settle(null));
      input.click();
    });
  }

  async function chooseProtocolScanFile(project, sheet, page) {
    const file = await pickProtocolScanFile();
    if (!file) return;
    if (!M.isFileAllowed("scans", file)) {
      global.alert(rejectedMessage({ kind: "scans" }, [file]));
      return;
    }
    await uploadProtocolScan(project, sheet, page, file);
  }

  async function uploadProtocolScan(project, sheet, page, file, options) {
    const opts = options || {};
    if (opts.undo !== false) recordUndo(project, null);
    const section = M.ensureScanSection(project);
    if (!project.nodes.includes(section)) addLog(project, L("добавлен раздел"), section.title);
    try {
      const record = await uploadOneFile(project, section, file);
      section.files = section.files || [];
      section.files.push(record);
      page.scanFileId = record.id;
      page.scanWidth = Number(record.width) || 0;
      page.scanHeight = Number(record.height) || 0;
      if (sheet.kind === "document") page.scanStatus = "present";
      addLog(project, L(sheet.kind === "document" ? "загружен скан документа" : "загружен скан протокола"), record.name || "");
      markDirty(project);
      renderTree();
      renderPane();
      renderHeader();
    } catch (err) {
      global.alert(L("Не удалось загрузить файл «") + file.name + "».");
    }
  }

  function setProtocolScan(project, sheet, page, file) {
    recordUndo(project, null);
    page.scanFileId = file.id;
    page.scanWidth = Number(file.width) || 0;
    page.scanHeight = Number(file.height) || 0;
    if (sheet.kind === "document") page.scanStatus = "present";
    addLog(project, L(sheet.kind === "document" ? "выбран скан документа" : "выбран скан протокола"), file.name || "");
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
  }

  async function addProtocolPage(project, sheet) {
    const file = await pickProtocolScanFile();
    if (!file) return;
    if (!M.isFileAllowed("scans", file)) {
      global.alert(rejectedMessage({ kind: "scans" }, [file]));
      return;
    }
    recordUndo(project, null);
    const page = M.createProtocolPage(sheet);
    S.protocolPage.set(sheet.id, M.protocolPages(sheet).length - 1);
    addLog(project, L("добавлена страница протокола"), "");
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
    await uploadProtocolScan(project, sheet, page, file, { undo: false });
  }

  function removeProtocolPageAction(project, sheet, index) {
    const pages = M.protocolPages(sheet);
    if (pages.length <= 1) {
      global.alert(L("В протоколе должна остаться хотя бы одна страница."));
      return;
    }
    if (!global.confirm(L("Удалить страницу протокола?"))) return;
    const page = pages[index];
    if (!page) return;
    recordUndo(project, null);
    M.removeProtocolPage(sheet, page.id);
    S.protocolPage.set(sheet.id, Math.max(0, Math.min(index, M.protocolPages(sheet).length - 1)));
    addLog(project, L("удалена страница протокола"), "");
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
  }

  async function addFormProtocolPage(project, sheet, template) {
    const file = await pickProtocolScanFile();
    if (!file) return;
    if (!M.isFileAllowed("scans", file)) {
      global.alert(rejectedMessage({ kind: "scans" }, [file]));
      return;
    }
    recordUndo(project, null);
    const page = M.createProtocolFormPage(sheet, template);
    S.protocolPage.set(sheet.id, M.protocolPages(sheet).length - 1);
    addLog(project, L("добавлена страница протокола"),
      NS.forms.nameFor(template, M.hasLang(project.originLang) ? project.originLang : "ru"));
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
    await uploadProtocolScan(project, sheet, page, file, { undo: false });
  }

  function openFormPicker(project, sheet) {
    const templates = NS.forms && typeof NS.forms.list === "function" ? NS.forms.list() : [];
    const uiLang = NS.i18n && typeof NS.i18n.lang === "function" ? NS.i18n.lang() : "ru";
    const modal = el("div", "modal modal--narrow form-picker-modal");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(el("h2", null, L("Выбрать бланк")));
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);
    if (!templates.length) {
      modal.appendChild(el("div", "modal-empty", L("Нет доступных бланков.")));
    } else {
      const grid = el("div", "form-picker");
      for (const template of templates) {
        const choice = button("form-choice");
        choice.append(
          el("span", "form-choice__title", NS.forms.nameFor(template, uiLang)),
          el("span", "form-choice__description", NS.forms.descriptionFor(template, uiLang))
        );
        choice.addEventListener("click", () => {
          closeModal();
          addFormProtocolPage(project, sheet, template);
        });
        grid.appendChild(choice);
      }
      const section = el("div", "modal-section");
      section.appendChild(grid);
      modal.appendChild(section);
    }
    showModal(modalOverlay(modal));
  }

  function renderProtocolEditorPane(pane, project, sheet, parentSection) {
    pane.appendChild(el("div", "pane-kicker", parentSection ? L("Протокол") + " · " + displayTitle(parentSection.title) : L("Протокол")));
    const title = el("input", "title-input");
    title.value = displayTitle(sheet.title) || "";
    title.placeholder = L("Заголовок протокола");
    title.setAttribute("aria-label", L("Заголовок листа"));
    title.addEventListener("input", () => {
      recordUndo(project, "sheet:" + sheet.id + ":title");
      sheet.title = title.value;
      markDirty(project);
      renderTree();
    });
    pane.appendChild(title);

    const pages = M.protocolPages(sheet);
    const index = protocolCurrentPage(sheet);
    const page = index >= 0 ? pages[index] : null;
    const bar = el("div", "protocol-toolbar protocol-toolbar--edit");
    bar.appendChild(el("div", "book-count", L("Листов: ") + pages.length));
    const nav = el("div", "protocol-nav");
    const prev = button("pane-icon-btn", "", L("Предыдущая страница"));
    prev.innerHTML = I.svg("chevron-left");
    prev.setAttribute("aria-label", L("Предыдущая страница"));
    prev.disabled = index <= 0;
    prev.addEventListener("click", () => {
      if (index <= 0) return;
      S.protocolPage.set(sheet.id, index - 1);
      renderPane();
    });
    const counter = el("span", "protocol-counter", pages.length ? (index + 1) + " / " + pages.length : "0 / 0");
    const next = button("pane-icon-btn", "", L("Следующая страница"));
    next.innerHTML = I.svg("chevron-right");
    next.setAttribute("aria-label", L("Следующая страница"));
    next.disabled = index < 0 || index >= pages.length - 1;
    next.addEventListener("click", () => {
      if (index < 0 || index >= pages.length - 1) return;
      S.protocolPage.set(sheet.id, index + 1);
      renderPane();
    });
    nav.append(prev, counter, next);
    bar.appendChild(nav);

    const actions = el("div", "protocol-actions");
    const add = button("btn btn--small", L("+ Страница"));
    add.addEventListener("click", () => addProtocolPage(project, sheet));
    actions.appendChild(add);
    const addForm = button("btn btn--small", L("+ Бланк"));
    addForm.addEventListener("click", () => openFormPicker(project, sheet));
    actions.appendChild(addForm);
    const headActions = el("div", "pane-toolbar__actions");
    if (page) {
      const missingPage = M.protocolPageMissing(page);
      if (!missingPage) {
        const scan = button("btn btn--small", page.scanFileId ? L("Заменить скан") : L("Загрузить скан"));
        scan.addEventListener("click", () => chooseProtocolScanFile(project, sheet, page));
        const pick = button("btn btn--small", L("Выбрать из сканов"));
        pick.addEventListener("click", () => openScanPicker(project, (file) => setProtocolScan(project, sheet, page, file)));
        actions.append(scan, pick);
      }
      const del = button("btn btn--small", L("Удалить страницу"));
      del.disabled = pages.length <= 1;
      del.addEventListener("click", () => removeProtocolPageAction(project, sheet, index));
      actions.appendChild(del);
      if (!missingPage) {
        const translate = button("btn btn--small", L("Перевести лист"));
        translate.addEventListener("click", () => openSheetTranslateModal(project, sheet));
        actions.appendChild(translate);
      }
      const print = button("btn pane-icon-btn protocol-print-btn", "", L("Печать"));
      print.innerHTML = I.svg("print");
      print.setAttribute("aria-label", L("Печать"));
      print.addEventListener("click", () => printProtocolSheet(project, sheet, S.uiLang));
      headActions.appendChild(print);
    }
    headActions.appendChild(nodeRemoveButton(project, sheet));
    bar.appendChild(headActions);
    bar.appendChild(actions);
    pane.appendChild(bar);

    if (!page) {
      pane.appendChild(el("p", "pane-hint", L("В протоколе нет страниц.")));
      return;
    }
    const spread = el("div", "protocol-spread");
    spread.style.setProperty("--protocol-ratio", String(protocolRatio(page)));
    spread.appendChild(protocolPageImage(project, page));

    const textPage = el("div", "protocol-page protocol-text");
    if (M.protocolPageMissing(page)) {
      textPage.classList.add("protocol-text--missing");
      textPage.appendChild(protocolMissingCopyContent(page));
    } else if (M.protocolPageForm(page)) {
      textPage.classList.add("protocol-form-page");
      const form = renderProtocolForm(project, sheet, page, project.originLang, { edit: true });
      textPage.appendChild(form);
    } else {
      const block = M.protocolPageTextBlock(sheet, page);
      if (block) {
        const area = el("textarea", "protocol-textarea");
        area.value = block.text || "";
        area.placeholder = L("Текст документа…");
        area.setAttribute("aria-label", L("Текст страницы"));
        area.spellcheck = false;
        area.addEventListener("input", () => {
          recordUndo(project, "sheet:" + sheet.id + ":block:" + block.id + ":text");
          block.text = area.value;
          markDirty(project);
        });
        textPage.appendChild(area);
      } else {
        textPage.appendChild(el("div", "protocol-empty", L("Текст страницы не найден.")));
      }
    }
    spread.appendChild(textPage);
    pane.appendChild(spread);
    if (M.protocolPageForm(page)) autoFitProtocolForm(textPage.querySelector(".pf-form"));
    const translatedLangs = Object.keys(sheet.translations || {}).filter((code) => code !== project.originLang && M.hasLang(code));
    if (translatedLangs.length) {
      pane.appendChild(el("p", "protocol-translated", L("Переводы: ") + translatedLangs.map((code) => M.langLabel(code)).join(", ")));
    }
  }

  function renderReadProtocolPane(pane, project, sheet, parentSection) {
    const pages = M.protocolPages(sheet);
    const index = protocolCurrentPage(sheet);
    const page = index >= 0 ? pages[index] : null;
    const origin = M.hasLang(project.originLang) ? project.originLang : "ru";
    const language = M.hasLang(S.uiLang) ? S.uiLang : origin;
    const tr = language !== origin && sheet.translations ? (sheet.translations[language] || {}) : {};
    const translatedTitle = language !== origin && tr.title ? tr.title : "";
    const titleText = translatedTitle || displayTitle(sheet.title) || L("Без названия");

    pane.appendChild(el("div", "pane-kicker", parentSection ? L("Протокол") + " · " + displayTitle(parentSection.title) : L("Протокол")));
    pane.appendChild(el("h2", "pane-title", titleText));
    const bar = el("div", "protocol-toolbar protocol-toolbar--read");
    bar.appendChild(el("div", "book-count", L("Листов: ") + pages.length));

    const nav = el("div", "protocol-nav");
    const prev = button("pane-icon-btn", "", L("Предыдущая страница"));
    prev.innerHTML = I.svg("chevron-left");
    prev.setAttribute("aria-label", L("Предыдущая страница"));
    prev.disabled = index <= 0;
    prev.addEventListener("click", () => {
      if (index <= 0) return;
      S.protocolPage.set(sheet.id, index - 1);
      renderPane();
    });
    const counter = el("span", "protocol-counter", pages.length ? (index + 1) + " / " + pages.length : "0 / 0");
    const next = button("pane-icon-btn", "", L("Следующая страница"));
    next.innerHTML = I.svg("chevron-right");
    next.setAttribute("aria-label", L("Следующая страница"));
    next.disabled = index < 0 || index >= pages.length - 1;
    next.addEventListener("click", () => {
      if (index < 0 || index >= pages.length - 1) return;
      S.protocolPage.set(sheet.id, index + 1);
      renderPane();
    });
    nav.append(prev, counter, next);
    bar.appendChild(nav);
    const print = button("btn pane-icon-btn protocol-print-btn", "", L("Печать"));
    print.innerHTML = I.svg("print");
    print.setAttribute("aria-label", L("Печать"));
    print.addEventListener("click", () => printProtocolSheet(project, sheet, language));
    bar.appendChild(print);
    pane.appendChild(bar);

    if (!page) {
      pane.appendChild(el("p", "pane-hint", L("В протоколе нет страниц.")));
      return;
    }
    const spread = el("div", "protocol-spread");
    spread.style.setProperty("--protocol-ratio", String(protocolRatio(page)));
    spread.appendChild(protocolPageImage(project, page));
    const textPage = el("div", "protocol-page protocol-text protocol-read-text");
    if (M.protocolPageMissing(page)) {
      textPage.classList.add("protocol-text--missing");
      textPage.appendChild(protocolMissingCopyContent(page));
      spread.appendChild(textPage);
      pane.appendChild(spread);
    } else if (M.protocolPageForm(page)) {
      textPage.classList.add("protocol-form-page");
      const form = renderProtocolForm(project, sheet, page, language);
      textPage.appendChild(form);
      spread.appendChild(textPage);
      pane.appendChild(spread);
      autoFitProtocolForm(form);
    } else {
      const body = el("div", "protocol-text-body");
      const block = M.protocolPageTextBlock(sheet, page);
      const original = block ? String(block.text || "") : "";
      const translated = language !== origin && block && tr.blocks ? String(tr.blocks[block.id] || "") : "";
      renderProtocolText(body, translated.trim() ? translated : original);
      textPage.appendChild(body);
      spread.appendChild(textPage);
      pane.appendChild(spread);
      autoFitProtocolText(body);
    }
  }

  /* ---------- лист «Документ» (редактор 1.4.0) ---------- */

  function documentScanStatus(page) {
    if (!page || pageIsMissing(page)) return "missing";
    if (page.scanFileId) return "present";
    // Без файла статус «present» считаем устаревшим (например, файл удалили).
    return ["pending", "missing", "none"].includes(page.scanStatus) ? page.scanStatus : "none";
  }

  function documentTextStatus(sheet, page) {
    if (!page || pageIsMissing(page)) return "missing";
    if (["transcribed", "pending", "none", "illegible"].includes(page.textStatus)) return page.textStatus;
    const block = pageTextBlockOf(sheet, page);
    return block && String(block.text || "").trim() ? "transcribed" : "none";
  }

  function documentStatusText(sheet, page) {
    if (!page || pageIsMissing(page)) return "";
    const scanLabels = {
      present: "Скан есть", pending: "Скан ожидается", missing: "Скан отсутствует", none: "Скана нет"
    };
    const textLabels = {
      transcribed: "Текст расшифрован", pending: "Текст ожидается", none: "Текста нет", illegible: "Текст нечитаем"
    };
    const scan = scanLabels[documentScanStatus(page)] || scanLabels.none;
    if (pageFormOf(page)) return L(scan);
    const text = textLabels[documentTextStatus(sheet, page)] || textLabels.none;
    return L(scan) + " · " + L(text);
  }

  function documentEmptyTextHint(sheet, page) {
    const status = documentTextStatus(sheet, page);
    if (status === "pending") return L("Текст ожидается");
    if (status === "illegible") return L("Текст нечитаем");
    if (status === "none") return L("Текста нет");
    return L("Текст страницы не найден.");
  }

  function documentVolumeText(volume) {
    const value = String(volume == null ? "" : volume).trim();
    if (!value) return "";
    if (/^[IVXLCDM]+$/i.test(value) || /^\d+$/.test(value)) return L("Том") + " " + value;
    return value;
  }

  function documentArchiveRefText(meta) {
    const ref = meta && meta.archivalRef && typeof meta.archivalRef === "object" ? meta.archivalRef : {};
    const from = ref.from == null || ref.from === "" ? null : Number(ref.from);
    const to = ref.to == null || ref.to === "" ? null : Number(ref.to);
    let range = "";
    if (Number.isFinite(from) && Number.isFinite(to)) {
      range = String(from) + (to !== from ? "–" + String(to) : "");
    } else if (Number.isFinite(from)) {
      range = String(from);
    } else if (Number.isFinite(to)) {
      range = String(to);
    }
    if (range) return L("л.") + " " + range;
    const sheet = String(ref.sheet == null ? "" : ref.sheet).trim();
    if (!sheet) return "";
    return /^л\./i.test(sheet) ? sheet : L("л.") + " " + sheet;
  }

  function mergeDocumentMeta(sheet, incoming, requireKey) {
    if (!sheet || sheet.kind !== "document") throw new Error("Лист не является документом.");
    const src = incoming && typeof incoming === "object" ? incoming : {};
    const current = sheet.document && typeof sheet.document === "object" ? sheet.document : {};
    const merged = Object.assign({}, current);
    for (const key of DOCUMENT_META_FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(src, key)) continue;
      if ((key === "source" || key === "archivalRef") && src[key] && typeof src[key] === "object" && !Array.isArray(src[key])) {
        merged[key] = Object.assign({}, current[key] && typeof current[key] === "object" ? current[key] : {}, src[key]);
      } else {
        merged[key] = src[key];
      }
    }
    merged.schema = 1;
    if (requireKey && !String(merged.key == null ? "" : merged.key).trim()) {
      throw new Error("У документа должен быть непустой key.");
    }
    let normalized = null;
    if (typeof M.normalizeSheet === "function") {
      try {
        normalized = M.normalizeSheet(Object.assign({}, sheet, {
          document: merged,
          pages: Array.isArray(sheet.pages) ? sheet.pages : [],
          blocks: Array.isArray(sheet.blocks) ? sheet.blocks : [],
          translations: sheet.translations || {}
        }));
      } catch (err) {
        normalized = null;
      }
    }
    sheet.document = normalized && normalized.document ? normalized.document : merged;
    return sheet.document;
  }

  function renderDocumentMeta(pane, sheet) {
    const meta = sheet && sheet.document ? sheet.document : {};
    const parts = [];
    const volumeText = documentVolumeText(meta.volume);
    if (volumeText) parts.push(volumeText);
    const archiveRef = documentArchiveRefText(meta);
    if (archiveRef) parts.push(archiveRef);
    if (meta.dateText) parts.push(String(meta.dateText));
    if (parts.length) pane.appendChild(el("p", "pane-hint document-meta", parts.join(" · ")));
    const who = [meta.author, meta.institution]
      .filter(Boolean)
      .map((value) => String(value).trim())
      .filter(Boolean);
    if (who.length) pane.appendChild(el("p", "pane-hint document-author", who.join(" · ")));
    const notes = String(meta.notes == null ? "" : meta.notes).trim();
    const rights = String(meta.rights == null ? "" : meta.rights).trim();
    const flags = Array.isArray(meta.flags)
      ? meta.flags.filter((flag) => typeof flag === "string" && flag).map(String)
      : [];
    const extraFlags = flags.filter((flag) => !notes.includes(flag));
    const detailText = [notes, rights, extraFlags.join(" · ")].filter(Boolean).join("\n");
    if (detailText) {
      const details = el("details", "document-notes");
      details.appendChild(el("summary", null, L("Примечания к документу")));
      details.appendChild(el("div", "document-notes__text", detailText));
      pane.appendChild(details);
    }
    const source = meta.source && typeof meta.source === "object" ? meta.source : {};
    const urls = [["RU", readUrl(source.ruUrl)], ["EN", readUrl(source.enUrl)]].filter((item) => item[1]);
    if (!urls.length) return;
    const line = el("p", "pane-hint document-source");
    urls.forEach((item, index) => {
      if (index) line.appendChild(document.createTextNode(" · "));
      const link = el("a", null, L("Источник") + " " + item[0]);
      link.href = item[1];
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      line.appendChild(link);
    });
    pane.appendChild(line);
  }

  function addDocumentPage(project, sheet) {
    if (typeof M.createDocumentPage !== "function") return;
    recordUndo(project, null);
    const page = M.createDocumentPage(sheet, { text: "", textStatus: "none" });
    if (!page) return;
    // Пустая страница из UI должна сразу иметь поле для текста.
    if (!page.blockId) {
      const block = M.createTextBlock("");
      sheet.blocks = sheet.blocks || [];
      sheet.blocks.push(block);
      page.blockId = block.id;
    }
    S.protocolPage.set(sheet.id, sheetPagesForUi(sheet).length - 1);
    addLog(project, L("добавлена страница документа"), page.label || "");
    markDirty(project);
    renderTree();
    renderPane();
    renderHeader();
  }

  function renderDocumentEditorPane(pane, project, sheet, parentSection) {
    const origin = sheetOriginLang(sheet, project);
    pane.appendChild(el("div", "pane-kicker", parentSection
      ? L("Документ") + " · " + displayTitle(parentSection.title)
      : L("Документ")));
    const title = el("input", "title-input");
    title.value = displayTitle(sheet.title) || "";
    title.placeholder = L("Заголовок листа");
    title.setAttribute("aria-label", L("Заголовок листа"));
    title.addEventListener("input", () => {
      recordUndo(project, "sheet:" + sheet.id + ":title");
      sheet.title = title.value;
      markDirty(project);
      renderTree();
    });
    pane.appendChild(title);
    renderDocumentMeta(pane, sheet);

    const pages = sheetPagesForUi(sheet);
    const index = protocolCurrentPage(sheet);
    const page = index >= 0 ? pages[index] : null;
    const bar = el("div", "protocol-toolbar protocol-toolbar--edit");
    bar.appendChild(el("div", "book-count", L("Страниц: ") + pages.length));
    const nav = el("div", "protocol-nav");
    const prev = button("pane-icon-btn", "", L("Предыдущая страница"));
    prev.innerHTML = I.svg("chevron-left");
    prev.setAttribute("aria-label", L("Предыдущая страница"));
    prev.disabled = index <= 0;
    prev.addEventListener("click", () => {
      if (index <= 0) return;
      S.protocolPage.set(sheet.id, index - 1);
      renderPane();
    });
    const counter = el("span", "protocol-counter", pages.length ? (index + 1) + " / " + pages.length : "0 / 0");
    const next = button("pane-icon-btn", "", L("Следующая страница"));
    next.innerHTML = I.svg("chevron-right");
    next.setAttribute("aria-label", L("Следующая страница"));
    next.disabled = index < 0 || index >= pages.length - 1;
    next.addEventListener("click", () => {
      if (index < 0 || index >= pages.length - 1) return;
      S.protocolPage.set(sheet.id, index + 1);
      renderPane();
    });
    nav.append(prev, counter, next);
    bar.appendChild(nav);

    const actions = el("div", "protocol-actions");
    const add = button("btn btn--small", L("+ Страница"));
    add.addEventListener("click", () => addDocumentPage(project, sheet));
    actions.appendChild(add);
    const translate = button("btn btn--small", L("Перевести лист"));
    translate.addEventListener("click", () => openSheetTranslateModal(project, sheet));
    actions.appendChild(translate);
    const headActions = el("div", "pane-toolbar__actions");
    if (page) {
      const missingPage = pageIsMissing(page);
      if (!missingPage) {
        const scan = button("btn btn--small", page.scanFileId ? L("Заменить скан") : L("Загрузить скан"));
        scan.addEventListener("click", () => chooseProtocolScanFile(project, sheet, page));
        const pick = button("btn btn--small", L("Выбрать из сканов"));
        pick.addEventListener("click", () => openScanPicker(project, (file) => setProtocolScan(project, sheet, page, file)));
        actions.append(scan, pick);
      }
      const print = button("btn pane-icon-btn protocol-print-btn", "", L("Печать"));
      print.innerHTML = I.svg("print");
      print.setAttribute("aria-label", L("Печать"));
      print.addEventListener("click", () => printProtocolSheet(project, sheet, S.uiLang));
      headActions.appendChild(print);
    }
    headActions.appendChild(nodeRemoveButton(project, sheet));
    bar.appendChild(headActions);
    bar.appendChild(actions);
    pane.appendChild(bar);

    if (!page) {
      pane.appendChild(el("p", "pane-hint", L("В документе нет страниц.")));
      return;
    }
    const statusLine = el("p", "protocol-note document-page-status", documentStatusText(sheet, page));
    if (statusLine.textContent) pane.appendChild(statusLine);

    const spread = el("div", "protocol-spread");
    spread.style.setProperty("--protocol-ratio", String(protocolRatio(page)));
    spread.appendChild(protocolPageImage(project, page));

    const textPage = el("div", "protocol-page protocol-text");
    if (pageIsMissing(page)) {
      textPage.classList.add("protocol-text--missing");
      textPage.appendChild(protocolMissingCopyContent(page));
    } else if (pageFormOf(page)) {
      textPage.classList.add("protocol-form-page");
      const form = renderProtocolForm(project, sheet, page, origin, { edit: true });
      textPage.appendChild(form);
    } else {
      const block = pageTextBlockOf(sheet, page);
      if (block) {
        const area = el("textarea", "protocol-textarea");
        area.value = block.text || "";
        area.placeholder = L("Текст документа…");
        area.setAttribute("aria-label", L("Текст страницы"));
        area.spellcheck = false;
        area.addEventListener("input", () => {
          recordUndo(project, "sheet:" + sheet.id + ":block:" + block.id + ":text");
          block.text = area.value;
          if (String(area.value || "").trim()) page.textStatus = "transcribed";
          else if (page.textStatus === "transcribed") page.textStatus = "none";
          if (statusLine) statusLine.textContent = documentStatusText(sheet, page);
          markDirty(project);
        });
        textPage.appendChild(area);
      } else {
        textPage.appendChild(el("div", "protocol-empty", documentEmptyTextHint(sheet, page)));
      }
    }
    spread.appendChild(textPage);
    pane.appendChild(spread);
    if (pageFormOf(page)) autoFitProtocolForm(textPage.querySelector(".pf-form"));
    const translatedLangs = Object.keys(sheet.translations || {}).filter((code) => code !== origin && M.hasLang(code));
    if (translatedLangs.length) {
      pane.appendChild(el("p", "protocol-translated",
        L("Переводы: ") + translatedLangs.map((code) => M.langLabel(code)).join(", ")));
    }
  }

  function renderReadDocumentPane(pane, project, sheet, parentSection) {
    const pages = sheetPagesForUi(sheet);
    const index = protocolCurrentPage(sheet);
    const page = index >= 0 ? pages[index] : null;
    const origin = sheetOriginLang(sheet, project);
    const language = M.hasLang(S.uiLang) ? S.uiLang : origin;
    const tr = language !== origin && sheet.translations ? (sheet.translations[language] || {}) : {};
    const translatedTitle = language !== origin && tr.title ? tr.title : "";
    const titleText = translatedTitle || displayTitle(sheet.title) || L("Без названия");

    pane.appendChild(el("div", "pane-kicker", parentSection
      ? L("Документ") + " · " + displayTitle(parentSection.title)
      : L("Документ")));
    pane.appendChild(el("h2", "pane-title", titleText));
    renderDocumentMeta(pane, sheet);

    const bar = el("div", "protocol-toolbar protocol-toolbar--read");
    bar.appendChild(el("div", "book-count", L("Страниц: ") + pages.length));
    const nav = el("div", "protocol-nav");
    const prev = button("pane-icon-btn", "", L("Предыдущая страница"));
    prev.innerHTML = I.svg("chevron-left");
    prev.setAttribute("aria-label", L("Предыдущая страница"));
    prev.disabled = index <= 0;
    prev.addEventListener("click", () => {
      if (index <= 0) return;
      S.protocolPage.set(sheet.id, index - 1);
      renderPane();
    });
    const counter = el("span", "protocol-counter", pages.length ? (index + 1) + " / " + pages.length : "0 / 0");
    const next = button("pane-icon-btn", "", L("Следующая страница"));
    next.innerHTML = I.svg("chevron-right");
    next.setAttribute("aria-label", L("Следующая страница"));
    next.disabled = index < 0 || index >= pages.length - 1;
    next.addEventListener("click", () => {
      if (index < 0 || index >= pages.length - 1) return;
      S.protocolPage.set(sheet.id, index + 1);
      renderPane();
    });
    nav.append(prev, counter, next);
    bar.appendChild(nav);
    if (page) {
      const print = button("btn pane-icon-btn protocol-print-btn", "", L("Печать"));
      print.innerHTML = I.svg("print");
      print.setAttribute("aria-label", L("Печать"));
      print.addEventListener("click", () => printProtocolSheet(project, sheet, language));
      bar.appendChild(print);
    }
    pane.appendChild(bar);

    if (!page) {
      pane.appendChild(el("p", "pane-hint", L("В документе нет страниц.")));
      return;
    }
    const status = documentStatusText(sheet, page);
    if (status) pane.appendChild(el("p", "protocol-note document-page-status", status));

    const spread = el("div", "protocol-spread");
    spread.style.setProperty("--protocol-ratio", String(protocolRatio(page)));
    spread.appendChild(protocolPageImage(project, page));
    const textPage = el("div", "protocol-page protocol-text protocol-read-text");
    if (pageIsMissing(page)) {
      textPage.classList.add("protocol-text--missing");
      textPage.appendChild(protocolMissingCopyContent(page));
      spread.appendChild(textPage);
      pane.appendChild(spread);
    } else if (pageFormOf(page)) {
      textPage.classList.add("protocol-form-page");
      const form = renderProtocolForm(project, sheet, page, language);
      textPage.appendChild(form);
      spread.appendChild(textPage);
      pane.appendChild(spread);
      autoFitProtocolForm(form);
    } else {
      const block = pageTextBlockOf(sheet, page);
      const original = block ? String(block.text || "") : "";
      const translated = language !== origin && block && tr.blocks ? String(tr.blocks[block.id] || "") : "";
      const shown = translated.trim() ? translated : original;
      if (shown.trim()) {
        const body = el("div", "protocol-text-body");
        renderProtocolText(body, shown);
        textPage.appendChild(body);
        spread.appendChild(textPage);
        pane.appendChild(spread);
        autoFitProtocolText(body);
      } else {
        textPage.appendChild(el("div", "protocol-empty", documentEmptyTextHint(sheet, page)));
        spread.appendChild(textPage);
        pane.appendChild(spread);
      }
    }
  }

  function renderSheetPane(pane, project, sheet, parentSection) {
    if (sheet.kind === "biography") {
      renderBiographyEditorPane(pane, project, sheet, parentSection);
      return;
    }
    if (sheet.kind === "card") {
      renderCardEditorPane(pane, project, sheet, parentSection);
      return;
    }
    if (sheet.kind === "protocol") {
      renderProtocolEditorPane(pane, project, sheet, parentSection);
      return;
    }
    if (sheet.kind === "document") {
      renderDocumentEditorPane(pane, project, sheet, parentSection);
      return;
    }
    pane.dataset.dropSheet = sheet.id;
    pane.appendChild(el("div", "pane-kicker", parentSection ? L("Лист · ") + displayTitle(parentSection.title) : L("Лист")));
    const title = el("input", "title-input");
    title.value = displayTitle(sheet.title) || "";
    title.placeholder = L("Заголовок листа");
    title.setAttribute("aria-label", L("Заголовок листа"));
    title.addEventListener("input", () => {
      recordUndo(project, "sheet:" + sheet.id + ":title");
      sheet.title = title.value;
      markDirty(project);
      renderTree();
    });
    pane.appendChild(title);

    const blocks = el("div", "blocks");
    (sheet.blocks || []).forEach((block, index) => {
      const blockEl = el("div", "block");
      if (block.type === "images") {
        blockEl.dataset.dropBlock = block.id;
        blockEl.dataset.dropSheet = sheet.id;
      }
      const head = el("div", "block-head");
      head.appendChild(el("span", "block-name", block.type === "images" ? L("Картинки") : L("Текст")));

      const ctrl = el("div", "block-ctrl");
      const up = button("", "↑", L("Поднять блок"));
      up.setAttribute("aria-label", L("Поднять блок"));
      up.disabled = index === 0;
      up.addEventListener("click", () => moveBlock(project, sheet, index, -1));
      const down = button("", "↓", L("Опустить блок"));
      down.setAttribute("aria-label", L("Опустить блок"));
      down.disabled = index === sheet.blocks.length - 1;
      down.addEventListener("click", () => moveBlock(project, sheet, index, 1));
      const del = button("", "×", L("Удалить блок"));
      del.setAttribute("aria-label", L("Удалить блок"));
      del.addEventListener("click", () => removeBlock(project, sheet, index));
      ctrl.append(up, down, del);
      head.appendChild(ctrl);
      blockEl.appendChild(head);

      if (block.type === "images") {
        const items = block.items || [];
        const isPair = block.layout === "pair" && items.length >= 2;
        const imgTop = el("div", "imgtop");
        const layoutSwitch = el("div", "layout-switch");
        const singleBtn = button("", L("1 в ширину"));
        singleBtn.classList.toggle("is-active", !isPair);
        singleBtn.addEventListener("click", () => {
          if (block.layout === "single") return;
          recordUndo(project, null);
          block.layout = "single";
          markDirty(project);
          renderPane();
        });
        const pairBtn = button("", L("2 в ряд"));
        pairBtn.classList.toggle("is-active", isPair);
        pairBtn.disabled = items.length < 2;
        pairBtn.addEventListener("click", () => {
          if (block.layout === "pair" || items.length < 2) return;
          recordUndo(project, null);
          block.layout = "pair";
          markDirty(project);
          renderPane();
        });
        layoutSwitch.append(singleBtn, pairBtn);
        imgTop.appendChild(layoutSwitch);
        blockEl.appendChild(imgTop);

        if (items.length) {
          const imagesEl = el("div", "images " + (isPair ? "is-pair" : "is-single"));
          items.forEach((item, index) => {
            const photo = el("div", "photo");
            const thumb = el("div", "thumb");
            const found = M.findFile(project, item.fileId);
            if (found) {
              const img = el("img");
              img.alt = found.file.name || L("Фото");
              thumb.appendChild(img);
              applyPhotoSources(img, project, found.file, isPair
                ? "(max-width: 900px) 50vw, 400px"
                : "(max-width: 900px) 100vw, 820px")
                .catch(() => { if (img.isConnected) thumb.textContent = L("Фото не найдено"); });
              attachFilePreview(thumb, project, found.file);
            } else {
              thumb.textContent = L("Фото не найдено");
            }
            const remove = button("photo-remove", "×", L("Удалить фото"));
            remove.setAttribute("aria-label", L("Удалить фото"));
            remove.addEventListener("click", () => removePhotoFromBlock(project, sheet, block, index));
            const caption = el("input", "photo-caption");
            caption.value = item.caption || "";
            caption.placeholder = L("Подпись к фото (необязательно)");
            caption.setAttribute("aria-label", L("Подпись к фото"));
            caption.addEventListener("input", () => {
              recordUndo(project, "sheet:" + sheet.id + ":block:" + block.id + ":img:" + index + ":caption");
              item.caption = caption.value;
              markDirty(project);
            });
            photo.append(thumb, remove, caption);
            imagesEl.appendChild(photo);
          });
          blockEl.appendChild(imagesEl);
        } else {
          blockEl.appendChild(el("div", "empty-block", L("Фото пока нет.")));
        }

        if (items.length < 2) {
          const actions = el("div", "img-actions");
          const choose = button("", L("Выбрать из фотоматериалов"));
          choose.addEventListener("click", () => {
            openPhotoPicker(project, (file) => addPhotoToBlock(project, sheet, block, file));
          });
          const upload = button("", L("Загрузить фото"));
          upload.addEventListener("click", () => choosePhotosForBlock(project, sheet, block));
          actions.append(choose, upload);
          blockEl.appendChild(actions);
        }
        blocks.appendChild(blockEl);
        return;
      }

      const tools = el("div", "tools");
      tools.setAttribute("role", "group");
      tools.setAttribute("aria-label", L("Форматирование текста"));
      [["##", "## ", "Заголовок раздела"], [">", "> ", "Цитата"], ["-", "- ", "Пункт списка"]].forEach(([label, prefix, hint]) => {
        const localizedHint = L(hint);
        const b = button("", label, localizedHint);
        b.title = localizedHint;
        b.setAttribute("aria-label", localizedHint);
        b.addEventListener("click", () => {
          recordUndo(project, "sheet:" + sheet.id + ":block:" + block.id + ":text");
          insertAtLineStart(area, prefix, () => {
            block.text = area.value;
            markDirty(project);
          });
          area.focus();
        });
        tools.appendChild(b);
      });
      head.insertBefore(tools, ctrl);

      const area = el("textarea", "text-block");
      area.value = block.text || "";
      area.placeholder = L("Текст…");
      area.setAttribute("aria-label", L("Текст блока"));
      area.title = L("Потяните за правый нижний угол, чтобы изменить высоту");
      area.addEventListener("input", () => {
        recordUndo(project, "sheet:" + sheet.id + ":block:" + block.id + ":text");
        block.text = area.value;
        markDirty(project);
      });
      blockEl.appendChild(area);
      blocks.appendChild(blockEl);
    });

    if (!(sheet.blocks || []).length) {
      blocks.appendChild(el("div", "empty-block", L("Блоков пока нет. Добавьте текстовый блок.")));
    }
    pane.appendChild(blocks);

    const links = el("div", "links");
    links.appendChild(el("h3", null, L("Ссылки внизу листа")));
    (sheet.links || []).forEach((link, index) => {
      const row = el("div", "link-row");
      const titleInput = el("input", "link-title");
      titleInput.value = link.title || "";
      titleInput.placeholder = L("Название");
      titleInput.setAttribute("aria-label", L("Название ссылки"));
      titleInput.addEventListener("input", () => {
        recordUndo(project, "sheet:" + sheet.id + ":link:" + link.id + ":title");
        link.title = titleInput.value;
        markDirty(project);
      });
      const urlInput = el("input", "link-url");
      urlInput.value = link.url || "";
      urlInput.placeholder = "https://…";
      urlInput.setAttribute("aria-label", L("Адрес ссылки"));
      urlInput.addEventListener("input", () => {
        recordUndo(project, "sheet:" + sheet.id + ":link:" + link.id + ":url");
        link.url = urlInput.value;
        markDirty(project);
      });
      const remove = button("link-remove", "×", L("Удалить ссылку"));
      remove.setAttribute("aria-label", L("Удалить ссылку"));
      remove.addEventListener("click", () => {
        recordUndo(project, null);
        sheet.links.splice(index, 1);
        addLog(project, L("удалена ссылка"), link.title || link.url || "");
        markDirty(project);
        renderTree();
        renderPane();
      });
      row.append(titleInput, urlInput, remove);
      links.appendChild(row);
    });
    const addLink = button("add-link", L("+ Ссылка"));
    addLink.addEventListener("click", () => {
      recordUndo(project, null);
      sheet.links = sheet.links || [];
      sheet.links.push(M.createLink());
      addLog(project, L("добавлена ссылка"), "");
      markDirty(project);
      renderTree();
      renderPane();
    });
    links.appendChild(addLink);
    pane.appendChild(links);

    const addRow = el("div", "add-row");
    const addText = button("", L("+ Текст"));
    addText.addEventListener("click", () => {
      recordUndo(project, null);
      sheet.blocks = sheet.blocks || [];
      sheet.blocks.push(M.createTextBlock());
      addLog(project, L("добавлен текстовый блок"), sheet.title || "");
      markDirty(project);
      renderTree();
      renderPane();
      const areas = pane.querySelectorAll(".text-block");
      if (areas.length) areas[areas.length - 1].focus();
    });
    addRow.appendChild(addText);

    const addImages = button("", L("+ Картинки"));
    addImages.addEventListener("click", () => {
      recordUndo(project, null);
      sheet.blocks = sheet.blocks || [];
      sheet.blocks.push(M.createImageBlock());
      addLog(project, L("добавлен блок картинок"), sheet.title || "");
      markDirty(project);
      renderTree();
      renderPane();
    });
    addRow.appendChild(addImages);
    pane.appendChild(addRow);

    const translateRow = el("div", "add-row translate-row");
    const translateBtn = button("", L("Перевести лист"));
    translateBtn.addEventListener("click", () => openSheetTranslateModal(project, sheet));
    translateRow.appendChild(translateBtn);
    const translatedLangs = Object.keys(sheet.translations || {}).filter((code) => code !== project.originLang && M.hasLang(code));
    if (translatedLangs.length) {
      translateRow.appendChild(el("span", "translate-existing",
        L("Переводы: ") + translatedLangs.map((code) => M.langLabel(code)).join(", ")));
    }
    pane.appendChild(translateRow);
  }

  function moveBlock(project, sheet, index, direction) {
    const target = index + direction;
    if (target < 0 || target >= sheet.blocks.length) return;
    recordUndo(project, null);
    const tmp = sheet.blocks[index];
    sheet.blocks[index] = sheet.blocks[target];
    sheet.blocks[target] = tmp;
    addLog(project, L("перемещён блок"), direction < 0 ? L("вверх") : L("вниз"));
    markDirty(project);
    renderTree();
    renderPane();
  }

  function removeBlock(project, sheet, index) {
    if (!window.confirm(L("Удалить блок?"))) return;
    recordUndo(project, null);
    const block = sheet.blocks[index];
    if (block && block.type === "images" && M.dropCaptionTranslations) {
      M.dropCaptionTranslations(sheet, block.id);
    }
    sheet.blocks.splice(index, 1);
    addLog(project, L("удалён блок"), sheet.title || "");
    markDirty(project);
    renderTree();
    renderPane();
  }

  /* ---------- модальные окна ---------- */

  function showModal(overlay, cleanup) {
    closeModal();
    modalRoot().appendChild(overlay);
    S.modal = { overlay, cleanup: typeof cleanup === "function" ? cleanup : null };
  }

  function closeModal() {
    if (!S || !S.modal) return;
    const current = S.modal;
    S.modal = null;
    if (current.cleanup) {
      try { current.cleanup(); } catch (err) { /* окно всё равно должно закрыться */ }
    }
    const overlay = current.overlay;
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function modalOverlay(modal) {
    const overlay = el("div", "modal-overlay");
    overlay.appendChild(modal);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeModal();
    });
    return overlay;
  }

  function errorNode(message) {
    const node = el("span", "modal-error", message || "");
    return node;
  }

  /* @site-only:begin */
  function setUnauthorizedError(node) {
    node.innerHTML = "";
    node.append(L("Требуется вход в админку. "));
    const link = el("a", null, L("Войти"));
    link.href = window.__UNK_ADMIN_PATH__ || "/admin/login-7f3c";
    link.target = "_blank";
    link.rel = "noopener";
    node.appendChild(link);
  }
  /* @site-only:end */

  function showStorageError(node, err) {
    /* @site-only:begin */
    if (err && err.code === "unauthorized") { setUnauthorizedError(node); return; }
    /* @site-only:end */
    node.textContent = String(err && err.message || err);
  }

  function formatDate(value) {
    if (!value) return "";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    const locale = currentUiLocale();
    try {
      return new Intl.DateTimeFormat(locale, {
        day: "2-digit", month: "2-digit", year: "numeric"
      }).format(d) + " " + new Intl.DateTimeFormat(locale, {
        hour: "2-digit", minute: "2-digit", hour12: false
      }).format(d);
    } catch (err) {
      return d.toISOString().replace("T", " ").slice(0, 16);
    }
  }

  function exportFileName(project, extension) {
    const base = String(project && project.title || L("проект"))
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    return (base || L("проект")) + (extension || ".unk");
  }

  function downloadBytes(bytes, fileName) {
    const blob = new global.Blob([bytes], { type: "application/zip" });
    const url = global.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => global.URL.revokeObjectURL(url), 1500);
  }

  async function finishImportedProject(project, file) {
    addLog(project, L("импортирован .unk"), file.name);
    markDirty(project);
    await flushSave(project);
    const st = getSaveState(project);
    if (st.error) throw st.error;
    return project;
  }

  async function importProjectFile(file, options) {
    const buffer = await file.arrayBuffer();
    const project = await K.importProject(buffer, S.storage, options);
    return finishImportedProject(project, file);
  }

  async function importPreparedProject(file, unpacked, options) {
    const project = await K.importUnpackedProject(unpacked, S.storage, options);
    return finishImportedProject(project, file);
  }

  async function openExistingProject(id) {
    if (S.open.has(id)) {
      closeModal();
      setActive(id);
      return S.open.get(id);
    }
    const project = await S.storage.get(id);
    closeModal();
    openProjectObject(project);
    return project;
  }

  async function importProjectFromUi(file) {
    const unpacked = await K.unpackProject(await file.arrayBuffer());
    const sourceId = unpacked.project.id;
    const projects = await S.storage.list();
    const alreadyOpen = S.open.has(sourceId);
    const alreadySaved = projects.some((item) => item.id === sourceId);
    if (!alreadyOpen && !alreadySaved) {
      const project = await importPreparedProject(file, unpacked);
      closeModal();
      openProjectObject(project);
      return project;
    }

    const existing = alreadyOpen ? S.open.get(sourceId) : await S.storage.get(sourceId);
    if (!existing) {
      const project = await importPreparedProject(file, unpacked);
      closeModal();
      openProjectObject(project);
      return project;
    }
    if (!global.confirm(L("Заменить существующий проект данными из файла?"))) return null;

    // Не даём отложенному сохранению старой копии завершиться после импорта.
    const oldState = getSaveState(existing);
    const wasDirty = Boolean(oldState.dirty);
    if (oldState.timer) {
      global.clearTimeout(oldState.timer);
      oldState.timer = 0;
    }
    oldState.dirty = false;
    try { await oldState.chain; } catch (err) { /* ошибка уже показана пользователю */ }

    const previousMode = alreadyOpen ? (S.modes.get(sourceId) || "read") : "read";
    let project;
    try {
      project = await importPreparedProject(file, unpacked, {
        projectId: sourceId,
        rev: Number.isFinite(Number(existing.rev)) ? Number(existing.rev) : 0,
        createdAt: existing.createdAt || null,
        updatedAt: existing.updatedAt || null,
        preserveFileIds: true
      });
    } catch (err) {
      // Импорт не удался — возвращаем отложенное сохранение старой копии.
      if (wasDirty) markDirty(existing);
      throw err;
    }

    // Файлы сохранили свои id, но их содержимое могло измениться:
    // сбрасываем кэш ссылок старой копии, чтобы не показывать старые blob-URL.
    releaseProjectFileUrls(sourceId);
    if (alreadyOpen) {
      S.open.delete(sourceId);
      S.selection.delete(sourceId);
      S.navHistory.delete(sourceId);
      S.modes.delete(sourceId);
      S.editLogAt.delete(sourceId);
      H.forget(sourceId);
    }
    closeModal();
    openProjectObject(project, previousMode);
    return project;
  }

  const PROJECT_SEARCH_SKIP_KEYS = new Set([
    "id", "type", "kind", "mime", "layout", "engine", "fileId", "scanFileId", "portraitFileId",
    "fieldId", "blockId", "pageId", "scanWidth", "scanHeight", "width", "height", "size",
    "createdAt", "updatedAt", "originLang", "minEditorVersion", "rev"
  ]);

  function projectSearchCollectStrings(value, parts, seen, depth) {
    if (depth > 8) return;
    if (typeof value === "string") {
      const text = value.trim();
      if (text) parts.push(text);
      return;
    }
    if (!value || typeof value !== "object") return;
    if (seen.has(value)) return;
    seen.add(value);
    if (Array.isArray(value)) {
      for (const item of value) projectSearchCollectStrings(item, parts, seen, depth + 1);
      return;
    }
    for (const [key, item] of Object.entries(value)) {
      if (PROJECT_SEARCH_SKIP_KEYS.has(key)) continue;
      projectSearchCollectStrings(item, parts, seen, depth + 1);
    }
  }

  function projectSheetSearchText(sheet) {
    const parts = [sheet.title || "", bookSheetType(sheet)];
    const seen = new Set();
    for (const key of ["blocks", "links", "bio", "card", "protocol", "pages", "document", "translations"]) {
      projectSearchCollectStrings(sheet[key], parts, seen, 0);
    }
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  function projectSpecialSearchText(node) {
    const parts = [node && node.kind === "author" ? L("Автор") : L("Общие данные")];
    projectSearchCollectStrings(node && node.data, parts, new Set(), 0);
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  function projectSearchSnippet(text, query) {
    const flat = String(text || "").replace(/\s+/g, " ").trim();
    const lower = normalizeSearchText(flat);
    const tokens = normalizeSearchText(query).split(" ").filter(Boolean);
    let pos = -1;
    for (const token of tokens) {
      const index = lower.indexOf(token);
      if (index >= 0 && (pos < 0 || index < pos)) pos = index;
    }
    if (pos < 0) return flat.slice(0, 150) + (flat.length > 150 ? "…" : "");
    const start = Math.max(0, pos - 40);
    const end = Math.min(flat.length, start + 160);
    return (start > 0 ? "…" : "") + flat.slice(start, end) + (end < flat.length ? "…" : "");
  }

  function projectSearchTitleScore(title, query) {
    return matchesSearchText(title || "", query) ? 0 : 2;
  }

  function openProjectSearch() {
    closeMenu();
    const project = activeProject();
    if (!project) return;
    const modal = el("div", "modal modal--wide project-search-modal");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", L("Поиск по проекту"));
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.appendChild(el("h2", null, L("Поиск по проекту")));
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const bar = el("label", "project-search__bar");
    const icon = el("span", "project-search__bar-icon");
    icon.innerHTML = I.svg("search");
    const input = el("input", "project-search__input");
    input.type = "search";
    input.placeholder = L("Поиск по проекту…");
    input.setAttribute("aria-label", L("Поиск по проекту"));
    input.autocomplete = "off";
    bar.append(icon, input);
    modal.appendChild(bar);
    const meta = el("div", "project-search__meta", "");
    modal.appendChild(meta);
    const resultsEl = el("div", "project-search__results");
    modal.appendChild(resultsEl);
    const empty = el("div", "project-search__empty", L("Ничего не найдено по запросу."));
    empty.hidden = true;
    modal.appendChild(empty);

    function openResult(result) {
      if (result.type === "file") {
        revealSelection(project, { type: "section", id: result.sectionId });
        closeModal();
        selectNode(project, { type: "section", id: result.sectionId });
        openFilePreview(project, result.file);
        return;
      }
      revealSelection(project, { type: result.type, id: result.id });
      closeModal();
      selectNode(project, { type: result.type, id: result.id });
    }

    function runSearch() {
      const query = input.value.trim();
      resultsEl.replaceChildren();
      if (!query) {
        meta.textContent = "";
        empty.hidden = true;
        return;
      }
      const results = [];
      function addResult(result, text) {
        result.score = projectSearchTitleScore(result.title, query);
        if (result.score !== 0 && !matchesSearchText(text || "", query)) return;
        result.snippet = result.snippet || projectSearchSnippet(text || "", query);
        results.push(result);
      }

      for (const node of M.orderedNodesForDisplay(project)) {
        if (node.type === "section") {
          const cfg = M.sectionConfig(node);
          const sectionTitle = cfg.canSheets ? displayTitle(node.title) : cfg.label;
          const sectionText = [sectionTitle, cfg.label].join(" ");
          if (matchesSearchText(sectionText, query)) {
            results.push({
              type: "section", id: node.id, title: sectionTitle || L("Без названия"),
              meta: cfg.label, icon: cfg.icon, rank: 1, score: 0,
              snippet: projectSearchSnippet(sectionText, query)
            });
          }
          for (const file of (node.files || [])) {
            if (!matchesSearchText(file.name || "", query)) continue;
            const isPdf = file.mime === "application/pdf" || /\.pdf$/i.test(file.name || "");
            results.push({
              type: "file", id: file.id, sectionId: node.id, file: file,
              title: file.name || L("Файл"), meta: L("Файл") + " · " + (sectionTitle || L("Без названия")),
              icon: isPdf ? "pdf" : cfg.icon, rank: 2, score: 0, snippet: ""
            });
          }
          for (const child of (node.children || [])) {
            if (!child || child.type !== "sheet") continue;
            const text = projectSheetSearchText(child);
            addResult({
              type: "sheet", id: child.id, title: displayTitle(child.title) || L("Без названия"),
              meta: bookSheetType(child) + " · " + (sectionTitle || L("Без названия")),
              icon: sheetIconName(child), toneClass: participantToneClass(child), rank: 3
            }, text);
          }
        } else if (node.type === "sheet") {
          const text = projectSheetSearchText(node);
          addResult({
            type: "sheet", id: node.id, title: displayTitle(node.title) || L("Без названия"),
            meta: bookSheetType(node), icon: sheetIconName(node),
            toneClass: participantToneClass(node), rank: 3
          }, text);
        } else if (node.type === "special") {
          const text = projectSpecialSearchText(node);
          addResult({
            type: "special", id: node.id,
            title: node.kind === "author" ? L("Автор") : L("Общие данные"),
            meta: L("Особый лист"), icon: node.kind === "author" ? "author" : "general", rank: 4
          }, text);
        }
      }
      const journalParts = [];
      projectSearchCollectStrings(project.log || [], journalParts, new Set(), 0);
      const journalText = journalParts.join(" ").replace(/\s+/g, " ").trim();
      if (matchesSearchText(journalText, query)) {
        results.push({
          type: "journal", id: "journal", title: L("Журнал"), meta: L("Служебное"),
          icon: "journal", rank: 5, score: 1, snippet: projectSearchSnippet(journalText, query)
        });
      }
      results.sort((a, b) => (a.score - b.score) || (a.rank - b.rank));
      meta.textContent = results.length ? L("Найдено: {count}", { count: results.length }) : "";
      empty.hidden = results.length > 0;
      for (const result of results) {
        const item = button("project-search__result");
        item.type = "button";
        const resultIcon = el("span", "project-search__icon" + (result.toneClass ? " " + result.toneClass : ""));
        resultIcon.innerHTML = I.svg(result.icon || "sheet");
        const text = el("span", "project-search__text");
        text.appendChild(el("span", "project-search__title", result.title));
        text.appendChild(el("span", "project-search__path", result.meta));
        if (result.snippet) text.appendChild(el("span", "project-search__snippet", result.snippet));
        item.append(resultIcon, text);
        item.addEventListener("click", () => openResult(result));
        resultsEl.appendChild(item);
      }
    }

    let searchTimer = 0;
    input.addEventListener("input", () => {
      global.clearTimeout(searchTimer);
      searchTimer = global.setTimeout(runSearch, 80);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      const first = resultsEl.querySelector("button");
      if (!first) return;
      event.preventDefault();
      first.click();
    });
    showModal(modalOverlay(modal), () => global.clearTimeout(searchTimer));
    global.setTimeout(() => input.focus(), 0);
  }

  function openEditorFaq() {
    closeMenu();
    const data = NS.editorFaq || { title: L("Частые вопросы о редакторе"), intro: "", items: [] };
    const modal = el("div", "modal modal--wide editor-faq");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(el("h2", null, data.title || L("Частые вопросы о редакторе")), el("p", null, data.intro || ""));
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);
    const body = el("div", "modal-section faq-body");
    for (const [index, item] of (data.items || []).entries()) {
      const details = el("details", "faq-item");
      if (index === 0) details.open = true;
      details.appendChild(el("summary", "faq-question", item.q));
      details.appendChild(el("div", "faq-answer", item.a));
      body.appendChild(details);
    }
    modal.appendChild(body);
    const foot = el("div", "modal-foot");
    const done = button("btn btn--primary", L("Понятно"));
    done.addEventListener("click", closeModal);
    foot.appendChild(done);
    modal.appendChild(foot);
    showModal(modalOverlay(modal));
  }

  function openCheckModal() {
    closeMenu();
    const project = activeProject();
    if (!project) return;
    const report = V.check(project);

    const modal = el("div", "modal modal--narrow");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(
      el("h2", null, L("Проверка проекта")),
      el("p", null, L("Блокирующих: ") + report.blocking.length + L(" · Предупреждений: ") + report.warnings.length)
    );
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const hasIssues = report.blocking.length > 0 || report.warnings.length > 0;
    if (hasIssues) {
      const searchSection = el("div", "modal-section check-search");
      const searchInput = el("input", "form-input check-search__input");
      searchInput.type = "search";
      searchInput.placeholder = L("Поиск по замечаниям");
      searchInput.setAttribute("aria-label", L("Поиск по замечаниям"));
      searchSection.appendChild(searchInput);
      modal.appendChild(searchSection);
    }
    const body = el("div", "modal-section check-body");
    const drawReport = (query) => {
      body.innerHTML = "";
      if (!hasIssues) {
        body.appendChild(el("p", "check-ok", L("Замечаний нет — проект готов.")));
        return;
      }
      const needle = normalizeSearchText(query || "");
      const matching = (items) => !needle ? items
        : items.filter((item) => normalizeSearchText(item.message).includes(needle));
      const blocking = matching(report.blocking);
      const warnings = matching(report.warnings);
      if (!blocking.length && !warnings.length) {
        body.appendChild(el("p", "check-ok", L("Ничего не найдено.")));
        return;
      }
      const addGroup = (title, items, kind) => {
        if (!items.length) return;
        body.appendChild(el("h3", "check-group-title", title + " · " + items.length));
        const list = el("div", "check-list");
        for (const item of items) {
          const row = el("div", "check-row check-row--" + kind);
          row.append(
            el("span", "check-mark", kind === "block" ? "✕" : "!"),
            el("span", "check-text", item.message)
          );
          list.appendChild(row);
        }
        body.appendChild(list);
      };
      addGroup(L("Блокирующие"), blocking, "block");
      addGroup(L("Предупреждения"), warnings, "warn");
    };
    const checkSearch = modal.querySelector(".check-search__input");
    if (checkSearch) checkSearch.addEventListener("input", () => drawReport(checkSearch.value));
    drawReport("");
    modal.appendChild(body);

    const foot = el("div", "modal-foot");
    const done = button("btn btn--primary", L("Понятно"));
    done.addEventListener("click", closeModal);
    foot.appendChild(done);
    modal.appendChild(foot);

    showModal(modalOverlay(modal));
  }

  /* @site-only:begin */
  /* ---------- публикация онлайн-проекта в дело ---------- */

  async function submitPublicProject(project) {
    await flushSave(project);
    const state = getSaveState(project);
    if (state.error) throw state.error;
    const exported = await K.exportProject(project, S.storage);
    const bytes = exported.bytes instanceof Uint8Array ? exported.bytes : new Uint8Array(exported.bytes);
    const response = await global.fetch("/api/public/editor-submit", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/zip",
        "X-File-Name": encodeURIComponent(exportFileName(project, ".unk"))
      },
      body: bytes
    });
    let data = null;
    try { data = await response.json(); } catch (err) { data = null; }
    if (!response.ok || !data || !data.ok) {
      const error = new Error((data && data.error) || (L("Ошибка сервера: ") + response.status));
      error.code = (data && data.code) || String(response.status);
      error.blocking = data && Array.isArray(data.blocking) ? data.blocking : [];
      throw error;
    }
    const article = { id: data.id, no: data.no, status: "review", path: null };
    S.published.set(project.id, article);
    renderHeader();
    return article;
  }

  async function publishProjectNow(project) {
    if (!project) throw new Error(L("Нет активного проекта."));
    if (!canPublishProject()) throw new Error("Публикация доступна только в онлайн-редакторе.");
    if (isPublicEditor()) return submitPublicProject(project);
    await flushSave(project);
    const state = getSaveState(project);
    if (state.error) throw state.error;
    const response = await global.fetch("/api/admin/editor/publish", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId: project.id })
    });
    let data = null;
    try { data = await response.json(); } catch (err) { data = null; }
    if (!response.ok || !data || !data.ok) {
      const error = new Error((data && data.error) || (L("Ошибка сервера: ") + response.status));
      error.code = response.status === 401 ? "unauthorized" : (data && data.code) || String(response.status);
      error.blocking = data && Array.isArray(data.blocking) ? data.blocking : [];
      throw error;
    }
    S.published.set(project.id, data.article);
    renderHeader();
    return data.article;
  }

  function showPublishSuccess(project, article) {
    const submitted = isPublicEditor();
    closeModal();
    const modal = el("div", "modal modal--narrow publish-success");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(
      el("h2", null, L(submitted ? "Отправлено на проверку" : "Опубликовано")),
      el("p", null, article.no + " · " + labelOf(project.title, L("Без названия")))
    );
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);
    const body = el("div", "modal-section");
    const publishedText = L(submitted
      ? "Проект отправлен редакции. После проверки он появится на сайте."
      : "Проект опубликован");
    body.appendChild(el("p", "publish-success__text", publishedText + (/[.!?。！？]$/.test(publishedText) ? "" : ".")));
    modal.appendChild(body);
    const foot = el("div", "modal-foot");
    if (!submitted) {
      const link = el("a", "btn btn--primary publish-link", L("Открыть на сайте"));
      link.href = article.path;
      link.target = "_blank";
      link.rel = "noopener";
      foot.appendChild(link);
    }
    const done = button("btn", L("Понятно"));
    done.addEventListener("click", closeModal);
    foot.appendChild(done);
    modal.appendChild(foot);
    showModal(modalOverlay(modal));
  }

  function openPublishDialog() {
    closeMenu();
    const project = activeProject();
    if (!project || !canPublishProject()) return;
    const submitted = isPublicEditor();
    const report = V.check(project);
    if (report.blocking.length) {
      openCheckModal();
      return;
    }
    const modal = el("div", "modal modal--narrow publish-modal");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(
      el("h2", null, L(submitted ? "Отправить проект на проверку?" : "Опубликовать проект на сайте?")),
      el("p", null, labelOf(project.title, L("Без названия")))
    );
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);
    const body = el("div", "modal-section");
    body.appendChild(el("p", "publish-lead", L(submitted
      ? "Проект будет отправлен на проверку редакции. Если всё в порядке, его опубликуют на сайте UNK."
      : "Будет создано дело на сайте UNK.")));
    if (report.warnings.length) {
      body.appendChild(el("p", "lang-note", L("Предупреждения") + ": " + report.warnings.length));
    }
    modal.appendChild(body);
    const foot = el("div", "modal-foot");
    const errNode = errorNode();
    const cancel = button("modal-cancel", L("Отмена"));
    cancel.addEventListener("click", closeModal);
    const publishLabel = L(submitted ? "Отправить на проверку" : "Опубликовать");
    const publish = button("btn btn--primary", publishLabel);
    publish.addEventListener("click", async () => {
      cancel.disabled = true;
      publish.disabled = true;
      close.disabled = true;
      publish.textContent = L(submitted ? "Отправка…" : "Публикация…");
      errNode.textContent = "";
      errNode.innerHTML = "";
      try {
        const article = await publishProjectNow(project);
        showPublishSuccess(project, article);
      } catch (err) {
        cancel.disabled = false;
        publish.disabled = false;
        close.disabled = false;
        publish.textContent = publishLabel;
        errNode.innerHTML = "";
        if (err && err.code === "unauthorized") {
          setUnauthorizedError(errNode);
        } else if (err && err.blocking && err.blocking.length) {
          errNode.textContent = err.blocking.map((item) => item.message).join(" ");
        } else {
          errNode.textContent = L(submitted ? "Не удалось отправить: " : "Не удалось опубликовать: ") + (err && err.message || err);
        }
      }
    });
    foot.append(errNode, cancel, publish);
    modal.appendChild(foot);
    showModal(modalOverlay(modal));
  }
  /* @site-only:end */

  /* ---------- открыть проект ---------- */

  function openProjectModal() {
    closeMenu();
    const modal = el("div", "modal modal--narrow");
    const head = el("div", "modal-head");
    const headText = el("div");
    headText.append(el("h2", null, L("Открыть проект")), el("p", null, L("Проекты, сохранённые в редакторе.")));
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const body = el("div", "modal-loading", L("Загрузка…"));
    modal.appendChild(body);

    const foot = el("div", "modal-foot");
    const errNode = errorNode();
    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".unk,.zip,application/zip";
    fileInput.hidden = true;
    const importBtn = button("btn", L("Открыть .unk с компьютера"));
    importBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      importBtn.disabled = true;
      importBtn.textContent = L("Открываю…");
      errNode.textContent = "";
      try {
        const imported = await importProjectFromUi(file);
        if (!imported) {
          importBtn.disabled = false;
          importBtn.textContent = L("Открыть .unk с компьютера");
        }
      } catch (err) {
        importBtn.disabled = false;
        importBtn.textContent = L("Открыть .unk с компьютера");
        errNode.textContent = String(err && err.message || err);
      } finally {
        fileInput.value = "";
      }
    });
    modal.appendChild(el("p", "modal-fs-note", L("Можно перетащить файл .unk или .zip прямо в это окно.")));
    foot.append(errNode, importBtn, fileInput);
    modal.appendChild(foot);

    const overlay = modalOverlay(modal);
    showModal(overlay);
    overlay.addEventListener("dragover", (event) => {
      if (!eventHasFiles(event)) return;
      event.preventDefault();
      overlay.classList.add("is-file-over");
    });
    overlay.addEventListener("dragleave", (event) => {
      if (!eventHasFiles(event)) return;
      if (!event.relatedTarget || !overlay.contains(event.relatedTarget)) overlay.classList.remove("is-file-over");
    });
    overlay.addEventListener("drop", (event) => {
      if (!eventHasFiles(event)) return;
      event.preventDefault();
      overlay.classList.remove("is-file-over");
      const files = Array.from(event.dataTransfer.files || []);
      if (!files.length) return;
      const file = files.find((item) => /\.(unk|zip)$/i.test(item.name || "")) || files[0];
      const transfer = new DataTransfer();
      transfer.items.add(file);
      try {
        fileInput.files = transfer.files;
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      } catch (err) {
        errNode.textContent = String(err && err.message || err);
      }
    });

    S.storage.list().then((projects) => {
      if (!overlay.isConnected) return;
      body.className = "";
      body.innerHTML = "";
      if (!projects.length) {
        body.appendChild(el("div", "modal-empty", L("Проектов пока нет. Создайте новый.")));
        return;
      }
      const list = el("div", "project-list");
      for (const item of projects) {
        const wrap = el("div", "project-row-wrap");
        const row = button("project-row");
        const ico = el("span", "row-icon");
        ico.innerHTML = I.svg("project-c");
        const main = el("span", "row-main");
        const title = el("span", "row-title", labelOf(item.title, L("Без названия")));
        const t = T.get(item.template);
        const metaParts = [t ? t.name : L("Проект"), M.langLabel(item.originLang)];
        if (item.updatedAt) metaParts.push(formatDate(item.updatedAt));
        main.append(title, el("span", "row-meta", metaParts.join(" · ")));
        row.append(ico, main);
        row.addEventListener("click", async () => {
          row.disabled = true;
          try {
            const project = await S.storage.get(item.id);
            openProjectObject(project);
            closeModal();
          } catch (err) {
            row.disabled = false;
            body.innerHTML = "";
            const errNode = errorNode();
            showStorageError(errNode, err);
            body.appendChild(errNode);
          }
        });
        wrap.appendChild(row);
        list.appendChild(wrap);
      }
      body.appendChild(list);
    }).catch((err) => {
      if (!overlay.isConnected) return;
      body.className = "";
      body.innerHTML = "";
      const errNode = errorNode();
      showStorageError(errNode, err);
      body.appendChild(errNode);
    });
  }

  /* ---------- новый проект ---------- */

  function openNewProjectModal() {
    closeMenu();
    let selectedTemplate = "case";
    let selectedLang = M.hasLang(S.uiLang) ? S.uiLang : "en";
    let projectDirHandle = null;
    const needFolder = S.mode === "offline" && fileAccess.directory;
    let createBusy = false;
    let createButton = null;
    let chooseFolder = null;
    let folderFlashTimer = 0;
    let refreshCreateState = () => {};

    const modal = el("div", "modal modal--new-project");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "newProjectTitle");
    const head = el("div", "modal-head");
    const headText = el("div");
    const title = el("h2", null, L("Новый проект"));
    title.id = "newProjectTitle";
    headText.append(
      title,
      el("p", null, L("Выберите шаблон и язык оригинала"))
    );
    const close = button("modal-close", "×", L("Закрыть"));
    close.setAttribute("aria-label", L("Закрыть"));
    close.addEventListener("click", closeModal);
    head.append(headText, close);
    modal.appendChild(head);

    const tplSection = el("div", "modal-section");
    tplSection.appendChild(el("h3", null, L("Шаблон")));
    const cards = el("div", "templates");
    T.list.forEach((tpl) => {
      const card = button("template-card" + (tpl.id === selectedTemplate ? " is-selected" : ""));
      card.dataset.template = tpl.id;
      const ico = el("div", "ticon");
      ico.innerHTML = I.svg(tpl.icon);
      const check = el("span", "template-check", "✓");
      card.append(ico, el("b", null, tpl.name), el("span", "desc", tpl.description), check);
      card.addEventListener("click", () => {
        selectedTemplate = tpl.id;
        cards.querySelectorAll(".template-card").forEach((c) => {
          c.classList.toggle("is-selected", c === card);
        });
      });
      cards.appendChild(card);
    });
    tplSection.appendChild(cards);
    modal.appendChild(tplSection);

    const langSection = el("div", "modal-section");
    langSection.appendChild(el("h3", null, L("Язык оригинала")));
    const langWrap = el("div", "lang");
    const select = el("select");
    select.setAttribute("aria-label", L("Язык оригинала"));
    M.LANGS.forEach((lang) => {
      const opt = el("option", null, lang.label);
      opt.value = lang.code;
      if (lang.code === selectedLang) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener("change", () => {
      selectedLang = select.value;
    });
    langWrap.appendChild(select);
    langSection.appendChild(langWrap);
    langSection.appendChild(el("p", "lang-note", L("На этом языке вы напишете текст первым; другие языки добавите позже.")));
    modal.appendChild(langSection);

    if (needFolder) {
      const folderSection = el("div", "modal-section");
      folderSection.appendChild(el("h3", null, L("Папка проекта *")));
      const folderRow = el("div", "folder-row");
      const folderName = el("span", "folder-name", L("Папка не выбрана"));
      chooseFolder = button("folder-choose", L("Выбрать папку"));
      chooseFolder.addEventListener("click", async () => {
        chooseFolder.disabled = true;
        try {
          const dir = await pickProjectDirectory();
          if (dir) {
            projectDirHandle = dir;
            folderName.textContent = dir.name || L("Выбранная папка");
            folderName.classList.add("is-set");
            chooseFolder.classList.remove("is-attention");
            if (folderFlashTimer) {
              global.clearTimeout(folderFlashTimer);
              folderFlashTimer = 0;
            }
            refreshCreateState();
          }
        } catch (err) {
          errNode.textContent = L("Не удалось выбрать папку: ") + (err && err.message || err);
        } finally {
          chooseFolder.disabled = false;
        }
      });
      folderRow.append(folderName, chooseFolder);
      folderSection.appendChild(folderRow);
      folderSection.appendChild(el("p", "lang-note", L("Файл проекта .unk будет сохраняться в эту папку.")));
      modal.appendChild(folderSection);
    } else if (!fileAccess.directory) {
      modal.appendChild(el("p", "modal-fs-note", L("Этот браузер не умеет писать в выбранную папку. Проект можно будет скачать кнопкой «Сохранить» в формате .unk.")));
    }

    const foot = el("div", "modal-foot");
    const errNode = errorNode();
    const cancel = button("modal-cancel", L("Отмена"));
    cancel.addEventListener("click", closeModal);
    const create = button("btn btn--primary", L("Создать проект"));
    createButton = create;
    refreshCreateState = () => {
      const missingFolder = needFolder && !projectDirHandle;
      createButton.disabled = createBusy;
      createButton.classList.toggle("is-disabled", missingFolder || createBusy);
      createButton.setAttribute("aria-disabled", String(missingFolder || createBusy));
      createButton.title = missingFolder ? L("Сначала выберите папку проекта") : "";
    };
    refreshCreateState();
    create.addEventListener("click", async () => {
      if (createBusy) return;
      if (needFolder && !projectDirHandle) {
        if (chooseFolder) {
          if (folderFlashTimer) global.clearTimeout(folderFlashTimer);
          chooseFolder.classList.remove("is-attention");
          void chooseFolder.offsetWidth;
          chooseFolder.classList.add("is-attention");
          folderFlashTimer = global.setTimeout(() => {
            chooseFolder.classList.remove("is-attention");
            folderFlashTimer = 0;
          }, 950);
          chooseFolder.focus();
        }
        return;
      }
      createBusy = true;
      refreshCreateState();
      create.textContent = L("Создание…");
      errNode.textContent = "";
      errNode.innerHTML = "";
      const tpl = T.get(selectedTemplate) || T.list[0];
      const project = M.createProject({
        template: tpl.id,
        originLang: selectedLang,
        title: tpl.defaultTitle
      });
      T.apply(project, tpl.id);
      addLog(project, L("создан проект"), L("Шаблон: ") + tpl.name);
      if (tpl.id === "case") {
        addLog(project, L("создана стартовая структура"), L("Автор, Общие данные, Книга 1, материалы"));
      }
      try {
        const saved = await S.storage.create(project);
        let fileError = null;
        if (projectDirHandle) {
          rememberFileTarget(saved.id, { dirHandle: projectDirHandle, fileName: exportFileName(saved) });
          try {
            await saveProjectToFile(saved);
          } catch (err) {
            fileError = err;
          }
        }
        closeModal();
        openProjectObject(saved, "edit");
        if (fileError) {
          global.alert(L("Проект создан, но первый файл сохранить не удалось: ") + (fileError.message || fileError));
        }
      } catch (err) {
        createBusy = false;
        refreshCreateState();
        create.textContent = L("Создать проект");
        showStorageError(errNode, err);
      }
    });
    foot.append(errNode, cancel, create);
    modal.appendChild(foot);

    showModal(modalOverlay(modal));
  }

  function openProjectObject(project, mode) {
    const p = M.normalizeProject(project);
    const locked = isVersionLockedProject(p);
    if (!S.open.has(p.id)) {
      S.open.set(p.id, p);
      S.selection.set(p.id, { type: "project", id: p.id });
      S.navHistory.delete(p.id);
      S.modes.set(p.id, !locked && mode === "edit" ? "edit" : "read");
      if (!S.collapsed.has(p.id)) {
        const defaults = new Set();
        for (const node of (p.nodes || [])) {
          if (node && node.type === "section") defaults.add(node.id);
        }
        S.collapsed.set(p.id, defaults);
      }
      getSaveState(p);
      if (!S.fileTargets.has(p.id)) restoreFileTarget(p.id);
    } else if (locked) {
      S.modes.set(p.id, "read");
    }
    S.activeId = p.id;
    renderAll();
    setTimeout(() => {
      const input = document.querySelector("#pane .title-input");
      if (input) {
        input.focus();
        input.select();
      }
    }, 0);
  }

  function setActive(id) {
    if (!S.open.has(id)) return;
    S.activeId = id;
    ensureSelection(S.open.get(id));
    renderAll();
  }

  function closeProject(id, options) {
    const project = S.open.get(id);
    if (!project) return;
    const discard = Boolean(options && options.discard);
    const st = getSaveState(project);
    if (st.dirty && !discard) flushSave(project);
    releaseProjectFileUrls(id);
    S.open.delete(id);
    S.selection.delete(id);
    S.navHistory.delete(id);
    S.collapsed.delete(id);
    S.modes.delete(id);
    S.editLogAt.delete(id);
    /* @site-only:begin */
    if (S.published) S.published.delete(id);
    /* @site-only:end */
    H.forget(id);
    if (S.activeId === id) {
      const next = S.open.keys().next();
      S.activeId = next.done ? null : next.value;
      if (S.activeId) ensureSelection(S.open.get(S.activeId));
    }
    renderAll();
  }

  /* ---------- события и запуск ---------- */

  function onKeyDown(event) {
    if (event.key === "Escape") {
      if (treeDrag || treePointer) {
        event.preventDefault();
        cancelTreeInteraction();
        return;
      }
      if (S.modal) {
        event.preventDefault();
        closeModal();
      } else if (S.menu) {
        event.preventDefault();
        closeMenu();
      }
      return;
    }
    if (event.key === "F1") {
      if (!S.modal) {
        event.preventDefault();
        openEditorFaq();
      }
      return;
    }
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        const project = activeProject();
        if (!project) return;
        saveProjectToFile(project, { choose: Boolean(event.shiftKey) }).catch((err) => {
          if (!err || err.name !== "AbortError") {
            global.alert(L("Не удалось сохранить файл: ") + (err && err.message || err));
          }
        });
        return;
      }
      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) redoActive();
        else undoActive();
        return;
      }
      if (key === "y") {
        event.preventDefault();
        redoActive();
      }
    }
  }

  function onDocClick(event) {
    if (!S || !S.menu) return;
    if (S.menu.contains(event.target)) return;
    closeMenu();
  }

  /* ---------- внешний агент: операции над активным проектом ---------- */

  function agentActor(name) {
    return name ? "AI · " + String(name).slice(0, 80) : L("AI · внешний агент");
  }

  function agentClone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function agentSummary(project) {
    if (!project) return null;
    return {
      id: project.id,
      title: project.title,
      template: project.template,
      originLang: project.originLang,
      minEditorVersion: M.normalizeEditorVersion(project.minEditorVersion),
      rev: project.rev,
      sheets: M.countSheets(project),
      updatedAt: project.updatedAt,
      log: (project.log || []).length
    };
  }

  function agentProject(args) {
    if (args && args.id) {
      const found = S.open.get(String(args.id));
      if (found) return found;
      throw new Error(L("Проект id=") + args.id + L(" не открыт. Сначала project.open."));
    }
    const project = activeProject();
    if (!project) throw new Error(L("Нет активного проекта. Создайте или откройте проект."));
    return project;
  }

  function agentSheet(project, sheetId) {
    const id = String(sheetId || "");
    const found = id ? M.findNode(project, id) : null;
    if (!found || found.node.type !== "sheet") {
      throw new Error(L("Лист не найден: ") + (sheetId || L("не указан id")));
    }
    return found.node;
  }

  function agentCommit(project, who, action, detail, mutate) {
    recordUndo(project, null);
    const result = mutate();
    J.add(project, who, action, detail || "");
    markDirty(project);
    renderAll();
    return result;
  }

  function agentBridgeHttpBase() {
    const forced = global.UNK_EDITOR_BRIDGE;
    if (forced === true) {
      const loc = global.location;
      if (loc && (loc.protocol === "http:" || loc.protocol === "https:")) return loc.origin;
    }
    if (typeof forced === "string" && /^wss?:\/\//i.test(forced)) {
      try {
        const url = new URL(forced);
        return (url.protocol === "wss:" ? "https:" : "http:") + "//" + url.host;
      } catch (err) { /* ниже — только явный адрес или тот же origin */ }
    } else if (typeof forced === "string" && /^https?:\/\//i.test(forced)) {
      return forced.replace(/\/+$/, "");
    }
    try {
      const query = new URLSearchParams(global.location.search).get("bridge");
      if (query) {
        if (/^https?:\/\//i.test(query)) return query.replace(/\/+$/, "");
        if (/^wss?:\/\//i.test(query)) {
          const url = new URL(query);
          return (url.protocol === "wss:" ? "https:" : "http:") + "//" + url.host;
        }
        return "http://127.0.0.1:" + (Number(query) || 4318);
      }
    } catch (err) { /* ignore */ }
    return "";
  }

  function agentBytesToBase64(bytes) {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < view.length; i += chunk) {
      binary += String.fromCharCode.apply(null, view.subarray(i, i + chunk));
    }
    return global.btoa(binary);
  }

  function agentBase64ToBytes(text) {
    const binary = global.atob(String(text || ""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }

  async function agentStagedFile(args, fallbackName) {
    const a = args || {};
    if (a.stagedId) {
      const base = agentBridgeHttpBase();
      if (!base) throw new Error("Не удалось определить адрес моста для загрузки файла.");
      const res = await global.fetch(base + "/api/agent/stage?id=" + encodeURIComponent(a.stagedId), { cache: "no-store" });
      if (!res.ok) {
        let data = null;
        try { data = await res.json(); } catch (err) { data = null; }
        throw new Error((data && data.error) || ("Не удалось получить файл с моста: HTTP " + res.status));
      }
      const buffer = await res.arrayBuffer();
      let headerName = "";
      try { headerName = decodeURIComponent(res.headers.get("X-Stage-Name") || ""); } catch (err) { headerName = ""; }
      let headerMime = "";
      try { headerMime = decodeURIComponent(res.headers.get("X-Stage-Mime") || ""); } catch (err) { headerMime = ""; }
      const name = String(a.name || headerName || fallbackName || "file");
      const mime = String(a.mime || headerMime || res.headers.get("content-type") || "application/octet-stream");
      // Байты уже в памяти: сразу удаляем временную копию, не откладывая на потом.
      try {
        await global.fetch(base + "/api/agent/stage?id=" + encodeURIComponent(a.stagedId), { method: "DELETE" });
      } catch (err) { /* повторно удалит MCP/CLI или stageCleanup */ }
      return new global.File([buffer], name, { type: mime });
    }
    if (typeof a.dataBase64 === "string") {
      const name = String(a.name || fallbackName || "file");
      return new global.File([agentBase64ToBytes(a.dataBase64)], name, { type: String(a.mime || "application/octet-stream") });
    }
    throw new Error("Нужен stagedId или dataBase64.");
  }

  function agentPhotoMap(project) {
    return new Map(M.findPhotoFiles(project).map((row) => [row.file.id, row.file]));
  }

  function agentImageItems(project, items) {
    if (!Array.isArray(items)) throw new Error("items должен быть массивом.");
    if (items.length > 2) throw new Error("В блоке картинок может быть не больше двух фото.");
    const photos = agentPhotoMap(project);
    return items.map((item) => {
      if (!item || typeof item !== "object" || !item.fileId) throw new Error("У элемента картинки нужен fileId.");
      const fileId = String(item.fileId);
      if (!photos.has(fileId)) throw new Error("Фото не найдено в «Фотоматериалах»: " + fileId);
      return { fileId, caption: String(item.caption == null ? "" : item.caption) };
    });
  }

  function agentBlock(sheet, blockId) {
    const block = (sheet.blocks || []).find((item) => item.id === String(blockId || ""));
    if (!block) throw new Error("Блок не найден: " + (blockId || "не указан id"));
    return block;
  }

  function agentTargetLang(project, lang, originCode) {
    const code = String(lang || "");
    if (!M.hasLang(code)) throw new Error("Неизвестный язык перевода: " + (code || "пусто"));
    const origin = M.hasLang(originCode) ? originCode : project.originLang;
    if (code === origin) throw new Error("Язык перевода совпадает с языком оригинала.");
    return code;
  }

  function agentSheetTranslation(existing, incoming, replace) {
    const source = incoming && typeof incoming === "object" ? incoming : {};
    const base = !replace && existing ? existing : {};
    const saved = {
      title: replace ? "" : String(base.title || ""),
      blocks: Object.assign({}, replace ? {} : (base.blocks || {})),
      captions: Object.assign({}, replace ? {} : (base.captions || {})),
      bio: Object.assign({}, replace ? {} : (base.bio || {})),
      card: Object.assign({}, replace ? {} : (base.card || {})),
      links: {},
      engine: String(source.engine || base.engine || "agent"),
      updatedAt: String(source.updatedAt || base.updatedAt || U.now())
    };
    for (const [id, link] of Object.entries(replace ? {} : (base.links || {}))) {
      saved.links[id] = { title: String(link && link.title || ""), url: String(link && link.url || "") };
    }
    if (source.title != null) saved.title = String(source.title);
    if (source.blocks && typeof source.blocks === "object") {
      for (const [id, text] of Object.entries(source.blocks)) saved.blocks[id] = String(text == null ? "" : text);
    }
    if (source.captions && typeof source.captions === "object") {
      for (const [id, text] of Object.entries(source.captions)) saved.captions[id] = String(text == null ? "" : text);
    }
    if (source.bio && typeof source.bio === "object") {
      for (const [key, text] of Object.entries(source.bio)) saved.bio[key] = String(text == null ? "" : text);
    }
    if (source.card && typeof source.card === "object") {
      for (const [key, text] of Object.entries(source.card)) saved.card[key] = String(text == null ? "" : text);
    }
    if (source.links && typeof source.links === "object") {
      for (const [id, link] of Object.entries(source.links)) {
        const prev = saved.links[id] || { title: "", url: "" };
        saved.links[id] = {
          title: String(link && link.title != null ? link.title : prev.title),
          url: String(link && link.url != null ? link.url : prev.url)
        };
      }
    }
    return saved;
  }

  function agentSaveSheetTranslation(project, who, sheet, lang, translation) {
    recordUndo(project, null);
    sheet.translations = sheet.translations || {};
    sheet.translations[lang] = translation;
    J.add(project, who, "сохранён перевод листа агентом", M.langLabel(lang));
    markDirty(project);
    renderAll();
    return { sheetId: sheet.id, lang, translation: agentClone(translation) };
  }

  function agentGeneralTranslation(existing, incoming, replace) {
    const fields = ["title", "excerpt", "body", "consequences", "source", "place"];
    const source = incoming && typeof incoming === "object" ? incoming : {};
    const base = !replace && existing ? existing : {};
    const saved = {
      engine: String(source.engine || base.engine || "agent"),
      updatedAt: String(source.updatedAt || base.updatedAt || U.now())
    };
    for (const key of fields) {
      saved[key] = source[key] != null ? String(source[key]) : (replace ? "" : String(base[key] || ""));
    }
    return saved;
  }

  function agentSaveGeneralTranslation(project, who, general, lang, translation) {
    recordUndo(project, null);
    general.translations = general.translations || {};
    general.translations[lang] = translation;
    J.add(project, who, "сохранён перевод общих данных агентом", M.langLabel(lang));
    markDirty(project);
    renderAll();
    return { kind: "general", lang, translation: agentClone(translation) };
  }

  async function agentTranslateFields(fields, lang, sourceLang) {
    const translated = await translateTextList(fields.map((field) => field.source), lang, sourceLang || "ru");
    const out = {};
    fields.forEach((field, index) => { out[field.key] = String(translated[index] || ""); });
    return out;
  }

  async function exportProjectForAgent(project, format) {
    /* @site-only:begin */
    if (format === "legacy") return K.exportLegacyProject(project, S.storage);
    /* @site-only:end */
    return K.exportProject(project, S.storage);
  }

  function exportFormatExtension(format) {
    /* @site-only:begin */
    if (format === "legacy") return ".zip";
    /* @site-only:end */
    return ".unk";
  }

  async function agentExecute(op, args, clientName) {
    const a = args && typeof args === "object" ? args : {};
    const who = agentActor(clientName);
    const project = activeProject();
    // Старый алиас API: одна реализация с block.addText (включая index).
    if (op === "sheet.add_text_block") op = "block.addText";
    if (project && isVersionLockedProject(project) && ![
      "state", "project.list", "project.get", "project.check", "project.export",
      "project.open", "project.create", "project.import", "project.close", "project.mode",
      "ui.select", "ui.setLanguage"
    ].includes(op)) {
      throw new Error(L("Проект требует редактор версии ") + M.normalizeEditorVersion(project.minEditorVersion) +
        L(". Доступно только чтение."));
    }

    if (op === "state") {
      return {
        activeId: S.activeId,
        project: project ? agentSummary(project) : null,
        open: [...S.open.values()].map(agentSummary),
        mode: S.mode,
        projectMode: project ? effectiveProjectMode(project) : null,
        selection: project ? (S.selection.get(project.id) || null) : null,
        uiLang: S.uiLang,
        bridge: document.documentElement.dataset.agentBridge || "disconnected"
        /* @site-only:begin */
        ,publication: project ? (S.published.get(project.id) || null) : null
        /* @site-only:end */
      };
    }
    if (op === "project.list") {
      return { projects: await S.storage.list() };
    }
    if (op === "project.get") {
      const p = agentProject(a);
      return { project: agentClone(p) };
    }
    if (op === "project.open") {
      const id = String(a.id || "");
      if (!id) throw new Error(L("Нужен id проекта."));
      let p = S.open.get(id);
      if (!p) p = await S.storage.get(id);
      openProjectObject(p, "edit");
      return { project: agentSummary(activeProject()) };
    }
    if (op === "ui.select") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const selectedId = String(a.id || "");
      let selection = null;
      if (selectedId === "journal") selection = { type: "journal", id: "journal" };
      else if (selectedId === p.id) selection = { type: "project", id: p.id };
      else {
        const found = M.findNode(p, selectedId);
        if (!found) throw new Error(L("Узел не найден: ") + (a.id || L("не указан id")));
        selection = { type: found.node.type, id: found.node.id };
      }
      rememberSelection(p, S.selection.get(p.id));
      S.selection.set(p.id, selection);
      renderAll();
      return { selected: selection };
    }
    if (op === "project.create") {
      const template = M.TEMPLATE_IDS.includes(a.template) ? a.template : "blank";
      const originLang = M.hasLang(a.originLang) ? a.originLang : "en";
      const fallback = template === "case" ? L("Новое дело") : L("Новый проект");
      const p = M.createProject({ template, originLang, title: String(a.title || fallback).trim() || fallback });
      T.apply(p, template);
      J.add(p, who, L("создан проект агентом"), L("Шаблон: ") + template);
      const saved = await S.storage.create(p);
      openProjectObject(saved, "edit");
      return { project: agentSummary(activeProject()) };
    }
    if (op === "project.update") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      return agentCommit(p, who, L("изменены данные проекта агентом"), "", () => {
        if (typeof a.title === "string" && a.title.trim()) p.title = a.title.trim().slice(0, 200);
        if (a.originLang && M.hasLang(a.originLang)) p.originLang = a.originLang;
        return { project: agentSummary(p) };
      });
    }
    if (op === "project.close") {
      const p = agentProject(a);
      await flushSave(p);
      const id = p.id;
      closeProject(id);
      return { closed: id, activeId: S.activeId };
    }
    if (op === "project.mode") {
      const p = agentProject(a);
      const mode = a.mode === "edit" ? "edit" : a.mode === "read" ? "read" : null;
      if (!mode) throw new Error("mode должен быть «read» или «edit».");
      if (mode === "edit" && isVersionLockedProject(p)) {
        throw new Error(L("Проект требует редактор версии ") + M.normalizeEditorVersion(p.minEditorVersion) +
          L(". Доступно только чтение."));
      }
      if (mode === "read") await flushSave(p);
      S.modes.set(p.id, mode);
      renderAll();
      return { projectId: p.id, projectMode: mode, project: agentSummary(p) };
    }
    if (op === "ui.setLanguage") {
      const lang = String(a.lang || a.code || "");
      if (!UI_LANG_CODES.includes(lang)) throw new Error("Неизвестный язык интерфейса: " + (lang || "пусто"));
      S.uiLang = lang;
      if (NS.i18n) NS.i18n.setLang(lang);
      try { global.localStorage.setItem("unk-editor-ui-lang", lang); } catch (err) { /* ignore */ }
      const select = byId("uiLangSelect");
      if (select) select.value = lang;
      updateEditorFlag(lang);
      renderAll();
      return { uiLang: S.uiLang, dir: lang === "ar" ? "rtl" : "ltr" };
    }
    if (op === "special.update") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const kind = a.kind === "author" ? "author" : "general";
      const special = M.findSpecial(p, kind);
      if (!special) throw new Error(L("Нет листа «") + (kind === "author" ? L("Автор") : L("Общие данные")) + "».");
      const data = a.data && typeof a.data === "object" ? a.data : {};
      const allowed = kind === "author"
        ? ["name", "email", "phone", "consent"]
        : ["title", "excerpt", "body", "cat", "level", "eventDate", "place", "lat", "lon", "consequences", "source"];
      return agentCommit(p, who, L("изменён лист «") + special.title + L("» агентом"), "", () => {
        allowed.forEach((key) => {
          if (!(key in data)) return;
          if (key === "consent") special.data[key] = Boolean(data[key]);
          else if (key === "level") special.data[key] = Math.min(4, Math.max(1, Number(data[key]) || 2));
          else if (key === "lat" || key === "lon") {
            const n = Number(data[key]);
            special.data[key] = data[key] === "" || data[key] == null || !Number.isFinite(n) ? null : n;
          } else special.data[key] = String(data[key] == null ? "" : data[key]);
        });
        return { kind, data: agentClone(special.data) };
      });
    }
    if (op === "biography.update") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      if (sheet.kind !== "biography") throw new Error("Лист не является биографией: " + sheet.id);
      const data = a.data && typeof a.data === "object" ? a.data : {};
      if ("idCode" in data) {
        throw new Error(L("ID участника присваивается системой и не может быть изменён."));
      }
      if ("portraitFileId" in data && data.portraitFileId) {
        const portrait = M.findFile(p, String(data.portraitFileId));
        if (!portrait || M.sectionConfig(portrait.section).id !== "photo") throw new Error("Портрет должен быть файлом из «Фотоматериалов».");
      }
      return agentCommit(p, who, L("изменена биография агентом"), sheet.title || "", () => {
        sheet.bio = M.normalizeBio(sheet.bio);
        for (const key of M.BIO_TEXT_KEYS) {
          if (key in data) sheet.bio[key] = String(data[key] == null ? "" : data[key]);
        }
        if ("portraitFileId" in data) sheet.bio.portraitFileId = String(data.portraitFileId || "");
        if ("category" in data) sheet.bio.category = String(data.category == null ? "" : data.category);
        sheet.bio = M.normalizeBio(sheet.bio);
        return { sheetId: sheet.id, title: sheet.title, bio: agentClone(sheet.bio) };
      });
    }
    if (op === "card.update") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      if (sheet.kind !== "card") throw new Error(L("Лист не является карточкой: {id}", { id: sheet.id }));
      const data = a.data && typeof a.data === "object" ? a.data : {};
      if ("idCode" in data) {
        throw new Error(L("ID участника присваивается системой и не может быть изменён."));
      }
      return agentCommit(p, who, L("изменена карточка агентом"), sheet.title || "", () => {
        sheet.card = M.normalizeCard(sheet.card);
        for (const key of M.CARD_TEXT_KEYS) {
          if (key in data) sheet.card[key] = String(data[key] == null ? "" : data[key]);
        }
        for (const key of ["birthDate", "birthYear", "firstInterrogationDate"]) {
          if (key in data) sheet.card[key] = String(data[key] == null ? "" : data[key]);
        }
        if ("category" in data) sheet.card.category = String(data.category == null ? "" : data.category);
        sheet.card = M.normalizeCard(sheet.card);
        return { sheetId: sheet.id, title: sheet.title, card: agentClone(sheet.card) };
      });
    }
    if (op === "section.add") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      let kind = String(a.kind || "");
      let storageKind = a.storageKind ? String(a.storageKind) : "";
      if (M.STORAGE_KINDS[kind] && kind !== "storage") {
        storageKind = kind;
        kind = "storage";
      }
      if (!M.SECTION_KIND_LIST.includes(kind)) throw new Error(L("Неизвестный тип раздела: ") + (kind || L("пусто")));
      if (kind === "storage" && !M.STORAGE_KINDS[storageKind]) {
        throw new Error("Не указан вид хранилища: " + (storageKind || L("пусто")));
      }
      if (kind === "storage" && M.findStorageSection(p, storageKind)) {
        const profile = M.storageKind(storageKind);
        throw new Error(L("Хранилище «{name}» уже существует.", { name: profile.label }));
      }
      return agentCommit(p, who, L("добавлен раздел агентом"), "", () => {
        const section = kind === "storage"
          ? M.addStorageSection(p, storageKind)
          : M.addSection(p, "book", a.title != null ? String(a.title) : undefined);
        return { id: section.id, type: section.type, kind: section.kind, storageKind: section.storageKind || "", title: section.title };
      });
    }
    if (op === "section.rename") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const found = M.findNode(p, String(a.id || ""));
      if (!found || found.node.type !== "section") throw new Error(L("Раздел не найден."));
      if (found.node.kind !== "book") throw new Error(L("Название хранилища задаётся его типом и не меняется."));
      return agentCommit(p, who, L("изменено название раздела агентом"), "", () => {
        found.node.title = String(a.title == null ? found.node.title : a.title).slice(0, 200);
        return { id: found.node.id, title: found.node.title };
      });
    }
    if (op === "section.setKind") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const found = M.findNode(p, String(a.id || ""));
      if (!found || found.node.type !== "section") throw new Error(L("Раздел не найден."));
      let kind = String(a.kind || "");
      let storageKind = a.storageKind ? String(a.storageKind) : "";
      if (M.STORAGE_KINDS[kind] && kind !== "storage") {
        storageKind = kind;
        kind = "storage";
      }
      if (!M.SECTION_KIND_LIST.includes(kind)) {
        throw new Error(L("Неизвестный тип раздела: ") + (kind || L("пусто")));
      }
      const currentProfile = M.sectionConfig(found.node);
      const nextProfile = kind === "storage" ? M.STORAGE_KINDS[storageKind] : M.SECTION_KINDS.book;
      if (kind === "storage" && !nextProfile) {
        throw new Error("Не указан вид хранилища: " + (storageKind || L("пусто")));
      }
      if (currentProfile.id !== nextProfile.id) {
        throw new Error("Нельзя менять тип или вид раздела без переноса содержимого.");
      }
      return agentCommit(p, who, L("изменён тип раздела агентом"), found.node.title || "", () => {
        found.node.kind = kind;
        if (kind === "storage") {
          found.node.storageKind = nextProfile.id;
          found.node.title = nextProfile.label;
        } else {
          delete found.node.storageKind;
        }
        return {
          id: found.node.id, kind: found.node.kind, storageKind: found.node.storageKind || "",
          title: found.node.title, children: (found.node.children || []).length
        };
      });
    }
    if (op === "section.move") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const id = String(a.id || "");
      const targetId = String(a.targetId || "");
      const position = String(a.position || "");
      if (!id || !targetId || !["before", "after", "inside"].includes(position)) {
        throw new Error("Нужны id, targetId и position: before | after | inside.");
      }
      if (id !== targetId) {
        const changed = moveTreeNode(p, { id, type: "section", projectId: p.id }, targetId, position, who);
        if (!changed) throw new Error("Не удалось переместить раздел.");
      }
      return { changed: id !== targetId, project: agentSummary(p) };
    }
    if (op === "section.remove") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const found = M.findNode(p, String(a.id || ""));
      if (!found || found.node.type !== "section") throw new Error("Раздел не найден.");
      const ids = (found.node.files || []).reduce((all, file) => all.concat([file.id], file.displayId ? [file.displayId] : [], (file.variants || []).map((v) => v.id)), []);
      const result = agentCommit(p, who, "удалён раздел агентом", found.node.title || "", () => {
        if (!M.removeNode(p, found.node.id)) throw new Error("Раздел не найден.");
        if (S.selection.get(p.id) && S.selection.get(p.id).id === found.node.id) S.selection.set(p.id, { type: "project", id: p.id });
        return { id: found.node.id, title: found.node.title };
      });
      releaseFileUrls(p.id, ids);
      return result;
    }
    if (op === "sheet.add") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      let sectionId = a.sectionId ? String(a.sectionId) : null;
      const biographyMode = a.kind === "biography" || a.template === "biography";
      const cardMode = a.kind === "card" || a.template === "card";
      const protocolMode = a.kind === "protocol" || a.template === "protocol";
      const documentMode = a.kind === "document" || a.template === "document";
      const participantMode = biographyMode || cardMode;
      if (participantMode && !sectionId) {
        throw new Error(L("Биография может находиться только в хранилище."));
      }
      if (sectionId) {
        const found = M.findNode(p, sectionId);
        if (!found || found.node.type !== "section" || !M.sectionConfig(found.node).canSheets) {
          throw new Error(L("Лист можно добавить в книгу или в корень проекта."));
        }
        const profile = M.sectionConfig(found.node).id;
        if (participantMode && profile !== "participants") {
          throw new Error(L("Биография может находиться только в хранилище."));
        }
        if (!participantMode && profile === "participants") {
          throw new Error(L("В хранилище «Участники» можно добавить только биографию или карточку."));
        }
      }
      const addAction = protocolMode ? L("добавлен протокол")
        : documentMode ? L("добавлен документ")
        : L(biographyMode ? "добавлен лист биографии агентом" : "добавлен лист агентом");
      return agentCommit(p, who, addAction, "", () => {
        const sheet = protocolMode
          ? M.addProtocolSheet(p, sectionId || null, a.title == null ? undefined : String(a.title))
          : documentMode
          ? M.addDocumentSheet(p, sectionId || null, a.title == null ? undefined : String(a.title))
          : biographyMode
          ? M.addBiographySheet(p, sectionId || null, a.title == null ? undefined : String(a.title))
          : cardMode
          ? M.addCardSheet(p, sectionId || null, a.title == null ? undefined : String(a.title))
          : M.addSheet(p, sectionId || null, a.title == null ? undefined : String(a.title));
        if (!biographyMode && !cardMode && !protocolMode && !documentMode && typeof a.text === "string") {
          const block = (sheet.blocks || []).find((b) => b.type === "text") || M.createTextBlock("");
          if (!sheet.blocks.some((b) => b === block)) sheet.blocks.push(block);
          block.text = a.text;
        }
        const result = { id: sheet.id, title: sheet.title, sectionId: sectionId, blocks: agentClone(sheet.blocks) };
        if (biographyMode) {
          result.kind = "biography";
          result.bio = agentClone(sheet.bio);
        }
        if (cardMode) {
          result.kind = "card";
          result.card = agentClone(sheet.card);
        }
        if (protocolMode) {
          result.kind = "protocol";
          result.protocol = agentClone(sheet.protocol);
        }
        if (documentMode) {
          if (a.document && typeof a.document === "object") mergeDocumentMeta(sheet, a.document, false);
          delete result.blocks;
          result.kind = "document";
          result.document = agentClone(sheet.document || {});
          result.pages = agentClone(sheet.pages || []);
        }
        return result;
      });
    }
    if (op === "document.setMeta") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId || a.id);
      if (sheet.kind !== "document") throw new Error("Лист не является документом.");
      if (!a.document || typeof a.document !== "object" || Array.isArray(a.document)) {
        throw new Error("Нужен объект document.");
      }
      const preview = Object.assign({}, sheet.document || {});
      for (const key of DOCUMENT_META_FIELDS) {
        if (Object.prototype.hasOwnProperty.call(a.document, key)) preview[key] = a.document[key];
      }
      if (!String(preview.key == null ? "" : preview.key).trim()) {
        throw new Error("У документа должен быть непустой key.");
      }
      return agentCommit(p, who, L("изменены метаданные документа агентом"), sheet.title || "", () => {
        mergeDocumentMeta(sheet, a.document, true);
        return { sheetId: sheet.id, document: agentClone(sheet.document) };
      });
    }
    if (op === "document.replacePages") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId || a.id);
      if (sheet.kind !== "document") throw new Error("Лист не является документом.");
      if (!Array.isArray(a.pages)) throw new Error("pages должен быть массивом.");
      const built = a.pages.map((raw) => {
        const x = raw && typeof raw === "object" ? raw : {};
        const missing = x.missing === true;
        const scanFileId = missing ? "" : String(x.scanFileId == null ? "" : x.scanFileId).trim();
        let found = null;
        if (scanFileId) {
          found = M.findFile(p, scanFileId);
          if (!found) throw new Error("Файл скана не найден: " + scanFileId);
          if (!found.section || M.sectionConfig(found.section).id !== "scans") {
            throw new Error("Для страницы документа нужен файл из раздела «Сканы документов»: " + scanFileId);
          }
        }
        const text = missing ? "" : (x.text == null ? "" : String(x.text));
        const textStatus = missing
          ? "none"
          : (["transcribed", "pending", "none", "illegible"].includes(x.textStatus)
            ? x.textStatus
            : (text.trim() ? "transcribed" : "none"));
        const scanStatus = missing
          ? "none"
          : (["present", "pending", "missing", "none"].includes(x.scanStatus)
            ? x.scanStatus
            : (scanFileId ? "present" : "none"));
        const side = ["recto", "verso"].includes(x.side) ? x.side : "";
        const page = {
          scanFileId,
          scanWidth: Math.max(0, Number(x.scanWidth) || (found ? Number(found.file.width) : 0) || 0),
          scanHeight: Math.max(0, Number(x.scanHeight) || (found ? Number(found.file.height) : 0) || 0),
          label: String(x.label == null ? "" : x.label).trim().slice(0, 200),
          side,
          sourceAnchor: String(x.sourceAnchor == null ? "" : x.sourceAnchor),
          scanStatus,
          textStatus,
          text,
          sourceTextHash: String(x.sourceTextHash == null ? "" : x.sourceTextHash)
        };
        if (missing) {
          page.missing = true;
          page.missingLabel = String(x.missingLabel == null ? "" : x.missingLabel).trim().slice(0, 200);
        } else if (x.form && typeof x.form === "object" && typeof x.form.templateId === "string" && x.form.templateId) {
          page.form = Object.assign({}, x.form);
        }
        return page;
      });
      return agentCommit(p, who, L("заменены страницы документа агентом"), sheet.title || "", () => {
        M.replaceDocumentPages(sheet, built);
        S.protocolPage.set(sheet.id, 0);
        const pages = sheetPagesForUi(sheet).map((page) => ({
          id: page.id,
          label: page.label || "",
          side: page.side || "",
          sourceAnchor: page.sourceAnchor || "",
          scanFileId: page.scanFileId || "",
          scanWidth: page.scanWidth || 0,
          scanHeight: page.scanHeight || 0,
          scanStatus: page.scanStatus || "",
          textStatus: page.textStatus || "",
          blockId: page.blockId || "",
          missing: pageIsMissing(page),
          missingLabel: page.missingLabel || "",
          sourceTextHash: page.sourceTextHash || ""
        }));
        return { pages };
      });
    }
    if (op === "protocol.replacePages") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId || a.id);
      if (sheet.kind !== "protocol") throw new Error("Лист не является протоколом.");
      const sourcePages = Array.isArray(a.pages) ? a.pages : [];
      if (!sourcePages.length) throw new Error("В протоколе должна остаться хотя бы одна страница.");
      const pages = sourcePages.map((raw) => {
        const x = raw && typeof raw === "object" ? raw : {};
        const scanFileId = String(x.scanFileId == null ? "" : x.scanFileId).trim();
        const text = x.text == null ? "" : String(x.text);
        let found = null;
        if (scanFileId) {
          found = M.findFile(p, scanFileId);
          if (!found) throw new Error("Файл скана не найден: " + scanFileId);
          if (!found.section || M.sectionConfig(found.section).id !== "scans") throw new Error("Для страницы протокола нужен файл из раздела «Сканы документов»: " + scanFileId);
        }
        return {
          scanFileId,
          text,
          width: Math.max(0, Number(x.scanWidth) || (found ? Number(found.file.width) : 0) || 0),
          height: Math.max(0, Number(x.scanHeight) || (found ? Number(found.file.height) : 0) || 0)
        };
      });
      return agentCommit(p, who, L("изменён текст листа агентом"), sheet.title || "", () => {
        for (const oldPage of M.protocolPages(sheet).slice()) M.removeProtocolPage(sheet, oldPage.id);
        const out = pages.map((item) => {
          const page = M.createProtocolPage(sheet, item.scanFileId, item.width, item.height);
          const block = M.protocolPageTextBlock(sheet, page);
          if (block) block.text = item.text;
          return {
            id: page.id,
            scanFileId: page.scanFileId,
            blockId: page.blockId,
            scanWidth: page.scanWidth,
            scanHeight: page.scanHeight,
            textLength: item.text.length
          };
        });
        return { sheetId: sheet.id, title: sheet.title, pages: out };
      });
    }
    if (op === "form.list") {
      return {
        templates: NS.forms.list().map((template) => ({
          id: template.id,
          version: template.version,
          names: agentClone(template.names),
          descriptions: agentClone(template.descriptions),
          languages: Object.keys(template.html || {}),
          fields: agentClone(template.fields)
        }))
      };
    }
    if (op === "protocol.addMissingPage") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId || a.id);
      if (sheet.kind !== "protocol") throw new Error("Лист не является протоколом.");
      const pages = M.protocolPages(sheet);
      const label = String(a.label == null ? "" : a.label).trim().slice(0, 200);
      return agentCommit(p, who, L("добавлена отсутствующая страница протокола"), label, () => {
        const page = M.createMissingProtocolPage(sheet, label, a.width, a.height);
        let index = pages.length - 1;
        if (Number.isInteger(a.index)) index = Math.max(0, Math.min(a.index, pages.length - 1));
        else if (a.afterPageId) {
          const at = pages.findIndex((item) => item && item.id === String(a.afterPageId));
          if (at >= 0) index = at + 1;
        }
        pages.splice(index, 0, pages.pop());
        S.protocolPage.set(sheet.id, index);
        return { sheetId: sheet.id, pageId: page.id, index, pages: pages.length, missing: true, missingLabel: page.missingLabel };
      });
    }
    if (op === "protocol.addFormPage") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId || a.id);
      if (sheet.kind !== "protocol") throw new Error("Лист не является протоколом.");
      const template = NS.forms && NS.forms.get(String(a.templateId || ""));
      if (!template) throw new Error("Бланк не найден: " + String(a.templateId || ""));
      const scanFileId = String(a.scanFileId || "").trim();
      let foundFile = null;
      if (scanFileId) {
        foundFile = M.findFile(p, scanFileId);
        if (!foundFile) throw new Error("Файл скана не найден: " + scanFileId);
        if (!foundFile.section || M.sectionConfig(foundFile.section).id !== "scans") throw new Error("Для страницы протокола нужен файл из раздела «Сканы документов»: " + scanFileId);
      }
      return agentCommit(p, who, L("добавлена страница протокола"), NS.forms.nameFor(template, p.originLang), () => {
        const page = M.createProtocolFormPage(sheet, template, scanFileId,
          a.scanWidth || (foundFile ? foundFile.file.width : 0),
          a.scanHeight || (foundFile ? foundFile.file.height : 0),
          a.values && typeof a.values === "object" ? a.values : {});
        S.protocolPage.set(sheet.id, M.protocolPages(sheet).length - 1);
        return {
          sheetId: sheet.id,
          page: {
            id: page.id,
            scanFileId: page.scanFileId,
            scanWidth: page.scanWidth,
            scanHeight: page.scanHeight,
            templateId: page.form.templateId,
            fields: agentClone(page.form.fields)
          }
        };
      });
    }
    if (op === "protocol.applyForm") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId || a.id);
      if (sheet.kind !== "protocol") throw new Error("Лист не является протоколом.");
      const page = M.protocolPages(sheet).find((item) => item && item.id === String(a.pageId || ""));
      if (!page) throw new Error("Страница протокола не найдена: " + String(a.pageId || ""));
      const template = NS.forms && NS.forms.get(String(a.templateId || ""));
      if (!template) throw new Error("Бланк не найден: " + String(a.templateId || ""));
      return agentCommit(p, who, L("изменён текст листа агентом"), sheet.title || "", () => {
        M.setProtocolPageForm(sheet, page, template, a.values && typeof a.values === "object" ? a.values : {});
        return {
          sheetId: sheet.id,
          page: {
            id: page.id,
            scanFileId: page.scanFileId,
            scanWidth: page.scanWidth,
            scanHeight: page.scanHeight,
            templateId: page.form.templateId,
            fields: agentClone(page.form.fields)
          }
        };
      });
    }
    if (op === "sheet.rename") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      return agentCommit(p, who, L("изменён заголовок листа агентом"), "", () => {
        sheet.title = String(a.title == null ? sheet.title : a.title).slice(0, 200);
        return { id: sheet.id, title: sheet.title };
      });
    }
    if (op === "sheet.move") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const id = String(a.sheetId || a.id || "");
      const targetId = String(a.targetId || "");
      const position = String(a.position || "");
      if (!id || !targetId || !["before", "after", "inside"].includes(position)) {
        throw new Error("Нужны sheetId, targetId и position: before | after | inside.");
      }
      const found = M.findNode(p, id);
      if (!found || found.node.type !== "sheet") throw new Error(L("Лист не найден: ") + (id || L("не указан id")));
      if (id !== targetId) {
        const changed = moveTreeNode(p, { id, type: "sheet", projectId: p.id }, targetId, position, who);
        if (!changed) throw new Error("Не удалось переместить лист.");
      }
      return { changed: id !== targetId, project: agentSummary(p) };
    }
    if (op === "sheet.remove") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId || a.id);
      return agentCommit(p, who, "удалён лист агентом", sheet.title || "", () => {
        if (!M.removeNode(p, sheet.id)) throw new Error("Лист не найден.");
        if (S.selection.get(p.id) && S.selection.get(p.id).id === sheet.id) S.selection.set(p.id, { type: "project", id: p.id });
        return { sheetId: sheet.id, title: sheet.title };
      });
    }
    if (op === "sheet.set_text") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      let block = a.blockId ? (sheet.blocks || []).find((b) => b.id === String(a.blockId)) : null;
      if (a.blockId && (!block || block.type !== "text")) throw new Error(L("Текстовый блок не найден."));
      if (!block) block = (sheet.blocks || []).find((b) => b.type === "text") || null;
      return agentCommit(p, who, L("изменён текст листа агентом"), "", () => {
        if (!block) {
          block = M.createTextBlock("");
          sheet.blocks = sheet.blocks || [];
          sheet.blocks.push(block);
        }
        block.text = String(a.text == null ? "" : a.text);
        return { sheetId: sheet.id, blockId: block.id, text: block.text };
      });
    }
    if (op === "sheet.add_link") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      return agentCommit(p, who, L("добавлена ссылка агентом"), "", () => {
        const link = M.createLink();
        link.title = String(a.title || "");
        link.url = String(a.url || "");
        sheet.links = sheet.links || [];
        sheet.links.push(link);
        return { sheetId: sheet.id, linkId: link.id };
      });
    }
    if (op === "block.addText") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      return agentCommit(p, who, "добавлен текстовый блок агентом", sheet.title || "", () => {
        const block = M.createTextBlock(String(a.text == null ? "" : a.text));
        sheet.blocks = sheet.blocks || [];
        const index = Number.isInteger(a.index) ? Math.max(0, Math.min(sheet.blocks.length, a.index)) : sheet.blocks.length;
        sheet.blocks.splice(index, 0, block);
        return { sheetId: sheet.id, blockId: block.id, index, block: agentClone(block) };
      });
    }
    if (op === "block.addImages") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const items = a.items == null ? [] : agentImageItems(p, a.items);
      return agentCommit(p, who, "добавлен блок картинок агентом", sheet.title || "", () => {
        const block = M.createImageBlock();
        block.items = items;
        block.layout = a.layout === "pair" && items.length >= 2 ? "pair" : "single";
        sheet.blocks = sheet.blocks || [];
        const index = Number.isInteger(a.index) ? Math.max(0, Math.min(sheet.blocks.length, a.index)) : sheet.blocks.length;
        sheet.blocks.splice(index, 0, block);
        return { sheetId: sheet.id, blockId: block.id, index, block: agentClone(block) };
      });
    }
    if (op === "block.addImage") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const photos = agentPhotoMap(p);
      const fileId = String(a.fileId || "");
      if (!photos.has(fileId)) throw new Error("Фото не найдено в «Фотоматериалах»: " + (fileId || "пусто"));
      let block = a.blockId ? agentBlock(sheet, a.blockId) : null;
      if (block && block.type !== "images") throw new Error("Указанный блок не является блоком картинок.");
      if (block && (block.items || []).length >= 2) throw new Error("В блоке уже два фото.");
      return agentCommit(p, who, "добавлено фото на лист агентом", sheet.title || "", () => {
        if (!block) {
          block = M.createImageBlock();
          sheet.blocks = sheet.blocks || [];
          sheet.blocks.push(block);
        }
        block.items = block.items || [];
        block.items.push({ fileId, caption: String(a.caption == null ? "" : a.caption) });
        if (block.items.length >= 2) block.layout = a.layout === "single" ? "single" : "pair";
        else block.layout = "single";
        return { sheetId: sheet.id, blockId: block.id, block: agentClone(block) };
      });
    }
    if (op === "block.update") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const block = agentBlock(sheet, a.blockId);
      let nextItems = null;
      if (block.type === "images" && a.items !== undefined) nextItems = agentImageItems(p, a.items);
      return agentCommit(p, who, "изменён блок агентом", sheet.title || "", () => {
        if (block.type === "text") {
          if (a.text !== undefined) block.text = String(a.text == null ? "" : a.text);
        } else {
          if (nextItems) block.items = nextItems;
          if (a.layout === "single" || a.layout === "pair") block.layout = a.layout;
          if (block.layout === "pair" && (block.items || []).length < 2) block.layout = "single";
        }
        return { sheetId: sheet.id, block: agentClone(block) };
      });
    }
    if (op === "block.move") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const block = agentBlock(sheet, a.blockId);
      const index = sheet.blocks.indexOf(block);
      let target = null;
      if (Number.isInteger(a.index)) target = Math.max(0, Math.min(sheet.blocks.length - 1, a.index));
      else if (a.direction === "up") target = index - 1;
      else if (a.direction === "down") target = index + 1;
      if (target == null || target < 0 || target >= sheet.blocks.length) throw new Error("Нужно направление up/down или допустимый index.");
      if (target === index) return { changed: false, sheetId: sheet.id, blockId: block.id, index };
      return agentCommit(p, who, "перемещён блок агентом", a.direction === "up" ? L("вверх") : a.direction === "down" ? L("вниз") : String(target), () => {
        const current = sheet.blocks.indexOf(block);
        sheet.blocks.splice(current, 1);
        sheet.blocks.splice(target, 0, block);
        return { changed: true, sheetId: sheet.id, blockId: block.id, index: target, order: sheet.blocks.map((item) => item.id) };
      });
    }
    if (op === "block.remove") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const block = agentBlock(sheet, a.blockId);
      return agentCommit(p, who, "удалён блок агентом", sheet.title || "", () => {
        const index = sheet.blocks.indexOf(block);
        if (index >= 0) {
          if (block.type === "images" && M.dropCaptionTranslations) M.dropCaptionTranslations(sheet, block.id);
          sheet.blocks.splice(index, 1);
        }
        return { sheetId: sheet.id, blockId: block.id, removed: agentClone(block) };
      });
    }
    if (op === "block.setCaption") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const block = agentBlock(sheet, a.blockId);
      if (block.type !== "images") throw new Error("Указанный блок не является блоком картинок.");
      let index = Number.isInteger(a.index) ? a.index : -1;
      if (index < 0 && a.fileId) index = (block.items || []).findIndex((item) => item.fileId === String(a.fileId));
      if (index < 0 || index >= (block.items || []).length) throw new Error("Фото в блоке не найдено: укажите index или fileId.");
      return agentCommit(p, who, "изменена подпись к фото агентом", "", () => {
        block.items[index].caption = String(a.caption == null ? "" : a.caption);
        return { sheetId: sheet.id, blockId: block.id, index, item: agentClone(block.items[index]) };
      });
    }
    if (op === "link.update") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const link = (sheet.links || []).find((item) => item.id === String(a.linkId || ""));
      if (!link) throw new Error("Ссылка не найдена: " + (a.linkId || "не указан id"));
      return agentCommit(p, who, "изменена ссылка агентом", sheet.title || "", () => {
        if (a.title !== undefined) link.title = String(a.title == null ? "" : a.title);
        if (a.url !== undefined) link.url = String(a.url == null ? "" : a.url);
        return { sheetId: sheet.id, link: agentClone(link) };
      });
    }
    if (op === "link.remove") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const index = (sheet.links || []).findIndex((item) => item.id === String(a.linkId || ""));
      if (index < 0) throw new Error("Ссылка не найдена: " + (a.linkId || "не указан id"));
      return agentCommit(p, who, "удалена ссылка агентом", sheet.title || "", () => {
        const removed = sheet.links.splice(index, 1)[0];
        return { sheetId: sheet.id, removed: agentClone(removed) };
      });
    }
    if (op === "sheet.setTranslation") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const lang = agentTargetLang(p, a.lang, sheetOriginLang(sheet, p));
      const existing = sheet.translations && sheet.translations[lang];
      const saved = agentSheetTranslation(existing, a.translation, a.replace === true);
      return agentSaveSheetTranslation(p, who, sheet, lang, saved);
    }
    if (op === "sheet.translate") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sheet = agentSheet(p, a.sheetId);
      const lang = agentTargetLang(p, a.lang, sheetOriginLang(sheet, p));
      const existing = sheet.translations && sheet.translations[lang];
      const fields = sheetTranslationFields(sheet);
      const pending = fields.filter((field) => {
        if (field.auto === false) return false;
        if (a.overwrite === true) return true;
        const current = !existing ? "" : field.key === "title" ? existing.title
          : field.key.startsWith("block:") ? (existing.blocks || {})[field.key.slice(6)]
          : field.key.startsWith("caption:") ? (existing.captions || {})[field.key.slice(8)]
          : field.key.startsWith("bio:") ? (existing.bio || {})[field.key.slice(4)]
          : field.key.startsWith("card:") ? (existing.card || {})[field.key.slice(5)]
          : ((existing.links || {})[field.key.slice(5)] || {}).title;
        return !String(current || "").trim();
      });
      if (!pending.length) return { sheetId: sheet.id, lang, changed: false, translation: agentClone(existing) };
      const values = await agentTranslateFields(pending.map((field) => ({ key: field.key, source: field.value })), lang, sheetOriginLang(sheet, p));
      const draft = agentSheetTranslation(existing, { engine: "machine", updatedAt: U.now() }, false);
      for (const field of pending) {
        const value = String(values[field.key] || "");
        if (field.key === "title") draft.title = value;
        else if (field.key.startsWith("block:")) draft.blocks[field.key.slice(6)] = value;
        else if (field.key.startsWith("caption:")) draft.captions[field.key.slice(8)] = value;
        else if (field.key.startsWith("bio:")) draft.bio[field.key.slice(4)] = value;
        else if (field.key.startsWith("card:")) draft.card[field.key.slice(5)] = value;
        else if (field.key.startsWith("link:")) {
          const id = field.key.slice(5);
          draft.links[id] = Object.assign({ title: "", url: "" }, draft.links[id] || {}, { title: value });
        }
      }
      return Object.assign({ changed: true }, agentSaveSheetTranslation(p, who, sheet, lang, draft));
    }
    if (op === "general.setTranslation") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const general = M.findSpecial(p, "general");
      if (!general) throw new Error(L("Нет листа «Общие данные»."));
      const lang = agentTargetLang(p, a.lang);
      const existing = general.translations && general.translations[lang];
      const saved = agentGeneralTranslation(existing, a.translation, a.replace === true);
      return agentSaveGeneralTranslation(p, who, general, lang, saved);
    }
    if (op === "general.translate") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const general = M.findSpecial(p, "general");
      if (!general) throw new Error(L("Нет листа «Общие данные»."));
      const lang = agentTargetLang(p, a.lang);
      const existing = general.translations && general.translations[lang];
      const fields = generalTranslationFields(general);
      const pending = fields.filter((field) => {
        if (a.overwrite === true) return true;
        return !existing || !String(existing[field.key] || "").trim();
      });
      if (!pending.length) return { kind: "general", lang, changed: false, translation: agentClone(existing) };
      const values = await agentTranslateFields(pending.map((field) => ({ key: field.key, source: field.value })), lang, p.originLang);
      const draft = agentGeneralTranslation(existing, { engine: "machine", updatedAt: U.now() }, false);
      for (const field of pending) draft[field.key] = String(values[field.key] || "");
      return Object.assign({ changed: true }, agentSaveGeneralTranslation(p, who, general, lang, draft));
    }
    if (op === "file.list") {
      const p = agentProject(a);
      const files = [];
      for (const node of (p.nodes || [])) {
        if (node.type !== "section") continue;
        for (const file of (node.files || [])) {
          files.push({
            id: file.id, name: file.name || "", mime: file.mime || "", size: Number(file.size) || 0,
            sectionId: node.id, sectionKind: node.kind, storageKind: M.sectionConfig(node).id, displayId: file.displayId || null,
            variants: (file.variants || []).map((item) => ({ id: item.id, mime: item.mime || "", size: Number(item.size) || 0, width: Number(item.width) || 0, height: Number(item.height) || 0 }))
          });
        }
      }
      return { projectId: p.id, files };
    }
    if (op === "file.add") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const sectionFound = M.findNode(p, String(a.sectionId || ""));
      if (!sectionFound || sectionFound.node.type !== "section") throw new Error("Раздел не найден: " + (a.sectionId || "не указан id"));
      const section = sectionFound.node;
      const file = await agentStagedFile(a, "file");
      if (!M.isFileAllowed(section, file)) {
        throw new Error("Формат не поддерживается для раздела «" + section.title + "»: " + file.name);
      }
      recordUndo(p, null);
      const record = await uploadOneFile(p, section, file);
      section.files = section.files || [];
      section.files.push(record);
      J.add(p, who, "загружен файл агентом", (record.name || file.name || "").slice(0, 200));
      markDirty(p);
      renderAll();
      return { projectId: p.id, sectionId: section.id, sectionKind: section.kind, storageKind: M.sectionConfig(section).id, file: agentClone(record) };
    }
    if (op === "file.remove") {
      const p = activeProject();
      if (!p) throw new Error(L("Нет активного проекта."));
      const fileId = String(a.fileId || a.id || "");
      const found = M.findFile(p, fileId);
      if (!found) throw new Error("Файл не найден: " + (fileId || "не указан id"));
      recordUndo(p, null);
      const removed = M.removeFile(p, fileId);
      if (!removed) throw new Error("Не удалось удалить файл.");
      J.add(p, who, "удалён файл агентом", removed.file.name || "");
      markDirty(p);
      renderAll();
      releaseFileUrls(p.id, [removed.file.id].concat(removed.file.displayId ? [removed.file.displayId] : [], (removed.file.variants || []).map((item) => item.id)));
      return { projectId: p.id, removed: agentClone(removed.file), sectionId: removed.section.id };
    }
    if (op === "project.export") {
      const p = agentProject(a);
      await flushSave(p);
      const state = getSaveState(p);
      if (state.error) throw state.error;
      let format = "unk";
      /* @site-only:begin */
      if (a.format === "legacy") format = "legacy";
      /* @site-only:end */
      const result = await exportProjectForAgent(p, format);
      const bytes = result.bytes instanceof Uint8Array ? result.bytes : new Uint8Array(result.bytes);
      return {
        project: agentSummary(p),
        format,
        fileName: exportFileName(p, exportFormatExtension(format)),
        mime: "application/zip",
        size: bytes.length,
        dataBase64: agentBytesToBase64(bytes)
      };
    }
    if (op === "project.import") {
      const file = await agentStagedFile(a, "import.unk");
      const imported = await importProjectFile(file);
      J.add(imported, who, "импортирован .unk агентом", file.name);
      markDirty(imported);
      await flushSave(imported);
      openProjectObject(imported, "edit");
      return { project: agentSummary(imported) };
    }
    /* @site-only:begin */
    if (op === "project.publish") {
      const p = agentProject(a);
      const article = await publishProjectNow(p);
      return { article, project: agentSummary(p) };
    }
    /* @site-only:end */
    if (op === "project.check") {
      if (!project) throw new Error(L("Нет активного проекта."));
      return V.check(project);
    }
    if (op === "project.save") {
      if (!project) throw new Error(L("Нет активного проекта."));
      await flushSave(project);
      const saveState = getSaveState(project);
      if (saveState.error) throw saveState.error;
      return { project: agentSummary(project) };
    }
    if (op === "history.undo" || op === "history.redo") {
      if (!project) throw new Error(L("Нет активного проекта."));
      const direction = op === "history.undo" ? "undo" : "redo";
      const ok = H.apply(project, direction);
      if (ok) {
        J.add(project, who, direction === "undo" ? L("отмена действия агентом") : L("повтор действия агентом"), "");
        markDirty(project);
        renderAll();
      }
      return { changed: ok, project: agentSummary(project) };
    }
    throw new Error(L("Неизвестная операция: ") + String(op));
  }

  function storageForMode(mode) {
    /* @site-only:begin */
    if (mode === "online" && NS.storage.online) return NS.storage.online;
    /* @site-only:end */
    return NS.storage.offline;
  }

  function init() {
    if (S) return;
    S = {
      mode: global.UNK_EDITOR_MODE || "offline",
      storage: null,
      open: new Map(),
      activeId: null,
      selection: new Map(),
      navHistory: new Map(),
      collapsed: new Map(),
      sectionViews: new Map(),
      sectionQueries: new Map(),
      treeWidth: TREE_WIDTH_DEFAULT,
      translationRunning: false,
      save: new Map(),
      modes: new Map(),
      protocolPage: new Map(),
      editLogAt: new Map(),
      fileUrlCache: new Map(),
      fileTargets: new Map(),
      fileBusy: 0,
      uiLang: "en",
      who: null,
      modal: null,
      menu: null,
      /* @site-only:begin */
      published: new Map(),
      /* @site-only:end */
      suppressTreeClickUntil: 0
    };
    // Хранилище выбирается по режиму оболочки.
    S.storage = storageForMode(S.mode);
    // По умолчанию интерфейс английский. Уважаем выбор пользователя:
    // localStorage редактора, ?lang=..., затем общий cookie языка UNK.
    let chosenLang = "";
    try {
      const savedLang = global.localStorage.getItem("unk-editor-ui-lang");
      if (savedLang && UI_LANG_CODES.includes(savedLang)) chosenLang = savedLang;
    } catch (err) { /* ignore */ }
    try {
      const fromUrl = new URLSearchParams(global.location.search).get("lang");
      if (fromUrl && UI_LANG_CODES.includes(fromUrl)) chosenLang = fromUrl;
    } catch (err) { /* ignore */ }
    if (!chosenLang) {
      try {
        const match = String(global.document.cookie || "").match(/(?:^|;\s*)unk_lang=([^;]+)/);
        if (match && UI_LANG_CODES.includes(match[1])) chosenLang = match[1];
      } catch (err) { /* ignore */ }
    }
    if (chosenLang) S.uiLang = chosenLang;
    if (NS.i18n) NS.i18n.setLang(S.uiLang);
    if (global.document) global.document.title = "UNK — " + L("редактор");
    try {
      const savedTreeWidth = Number(global.localStorage.getItem(TREE_WIDTH_STORAGE));
      if (Number.isFinite(savedTreeWidth) && savedTreeWidth > 0) S.treeWidth = effectiveTreeWidth(savedTreeWidth);
    } catch (err) { /* ignore */ }

    const app = byId("app");
    if (!app) return;
    app.innerHTML = "" +
      '<header class="topbar">' +
        '<span class="brand"><span class="brand__mark">UNK</span><span class="brand__tag">' +
          brandLabel() + '</span></span>' +
        '<div class="top-actions">' +
          '<button class="top-icon" id="helpBtn" type="button" title="Частые вопросы о редакторе" aria-label="Частые вопросы о редакторе">?</button>' +
          '<button class="top-icon" id="searchBtn" type="button" title="Поиск по проекту" aria-label="Поиск по проекту" hidden>' + I.svg("search") + '</button>' +
          '<button class="top-icon" id="checkBtn" type="button" title="Проверить проект" aria-label="Проверить проект" hidden>' + I.svg("check") + '</button>' +
          /* @site-only:begin */
          '<button class="top-publish" id="publishBtn" type="button" title="Опубликовать" aria-label="Опубликовать" hidden>Опубликовать</button>' +
          /* @site-only:end */
          '<button class="top-mode" id="modeBtn" type="button" hidden>Редактировать</button>' +
          '<button class="top-icon" id="saveBtn" type="button" title="Сохранить .unk (Shift — выбрать другое место)" aria-label="Сохранить .unk">' + I.svg("save") + '</button>' +
          '<button class="top-icon" id="undoBtn" type="button" title="Отменить (Ctrl+Z)" aria-label="Отменить">↶</button>' +
          '<button class="top-icon" id="redoBtn" type="button" title="Повторить (Ctrl+Shift+Z)" aria-label="Повторить">↷</button>' +
        '</div>' +
        '<div class="top-right"><span class="save-pulse" aria-hidden="true"></span><span id="saveStatus"></span></div>' +
        '<label class="top-lang"><span class="top-lang__flag" id="uiLangFlag" aria-hidden="true"></span><select id="uiLangSelect" aria-label="Язык интерфейса" title="Язык интерфейса">' +
          UI_LANG_CODES.map((code) => {
            const lang = M.LANGS.find((item) => item.code === code);
            return '<option value="' + code + '"' + (code === S.uiLang ? " selected" : "") + '>' + (lang ? lang.label : code) + '</option>';
          }).join("") +
        '</select></label>' +
      "</header>" +
      '<main class="main" id="main"></main>' +
      '<footer class="projectbar" id="projectbar"></footer>';

    byId("undoBtn").addEventListener("click", undoActive);
    byId("redoBtn").addEventListener("click", redoActive);
    byId("modeBtn").addEventListener("click", toggleProjectMode);
    byId("helpBtn").addEventListener("click", openEditorFaq);
    byId("searchBtn").addEventListener("click", openProjectSearch);
    byId("checkBtn").addEventListener("click", openCheckModal);
    /* @site-only:begin */
    byId("publishBtn").addEventListener("click", openPublishDialog);
    /* @site-only:end */
    byId("saveBtn").addEventListener("click", async (event) => {
      const project = activeProject();
      if (!project) return;
      try {
        await saveProjectToFile(project, { choose: Boolean(event.shiftKey) });
      } catch (err) {
        global.alert(L("Не удалось сохранить файл: ") + (err && err.message || err));
      }
    });
    byId("uiLangSelect").addEventListener("change", (event) => {
      S.uiLang = event.currentTarget.value;
      if (NS.i18n) NS.i18n.setLang(S.uiLang);
      if (global.document) global.document.title = "UNK — " + L("редактор");
      try { global.localStorage.setItem("unk-editor-ui-lang", S.uiLang); } catch (err) { /* ignore */ }
      updateEditorFlag(S.uiLang);
      renderAll();
    });
    modalRoot();
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("click", onDocClick);
    const mainEl = byId("main");
    mainEl.addEventListener("dragover", (event) => {
      if (eventHasFiles(event)) onFileDragOver(event);
    });
    mainEl.addEventListener("drop", (event) => {
      if (eventHasFiles(event)) onFileDrop(event);
    });
    document.addEventListener("pointermove", onTreePointerMove, { passive: false });
    document.addEventListener("pointerup", onTreePointerUp);
    document.addEventListener("pointercancel", onTreePointerCancel);
    global.addEventListener("blur", cancelTreeInteraction);
    global.addEventListener("resize", () => {
      if (S) setTreeWidth(S.treeWidth, false);
    });
    let protocolRefitTimer = null;
    global.addEventListener("resize", () => {
      global.clearTimeout(protocolRefitTimer);
      protocolRefitTimer = global.setTimeout(refitProtocolPanes, 120);
    });
    document.addEventListener("dragenter", (event) => {
      if (!eventHasFiles(event)) return;
      fileDragDepth += 1;
      document.body.classList.add("is-file-drag");
    });
    document.addEventListener("dragleave", (event) => {
      if (!eventHasFiles(event)) return;
      fileDragDepth = Math.max(0, fileDragDepth - 1);
      if (!fileDragDepth) {
        document.body.classList.remove("is-file-drag");
        clearFileHover();
        clearTreeDropMarks();
      }
    });
    document.addEventListener("dragover", (event) => {
      if (eventHasFiles(event)) event.preventDefault();
    });
    document.addEventListener("drop", (event) => {
      if (!eventHasFiles(event)) return;
      fileDragDepth = 0;
      document.body.classList.remove("is-file-drag");
      clearFileHover();
    });
    const dropVeil = el("div", "drop-veil", L("Отпустите файл — добавлю в проект"));
    dropVeil.id = "dropVeil";
    document.body.appendChild(dropVeil);
    window.addEventListener("pagehide", flushAllDirty);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) flushAllDirty();
    });

    initWho();
    updateEditorFlag(S.uiLang);
    renderAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  NS.ui = { init };
  NS.agent = {
    execute: agentExecute,
    info: function () {
      const project = activeProject();
      if (!project) return { title: "", projectId: "", rev: null, minEditorVersion: null, projectMode: null };
      return {
        title: String(project.title || ""),
        projectId: String(project.id || ""),
        rev: project.rev,
        minEditorVersion: M.normalizeEditorVersion(project.minEditorVersion),
        projectMode: effectiveProjectMode(project)
      };
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
