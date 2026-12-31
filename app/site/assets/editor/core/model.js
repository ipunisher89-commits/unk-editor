(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const U = NS.util;

  const LANGS = [
    { code: "ru", get label() { return L("Русский"); } },
    { code: "en", label: "English" },
    { code: "de", label: "Deutsch" },
    { code: "es", label: "Español" },
    { code: "pt", label: "Português" },
    { code: "fr", label: "Français" },
    { code: "ja", label: "日本語" },
    { code: "zh", label: "中文" },
    { code: "ar", label: "العربية" },
    { code: "tr", label: "Türkçe" }
  ];

  const TEMPLATE_IDS = ["blank", "case"];
  const EDITOR_VERSION = "1.4.1";
  const BASELINE_EDITOR_VERSION = "1.0.0";
  const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)$/;
  const BIO_TEXT_KEYS = ["role", "birthDate", "deathDate", "birthPlace", "height", "status", "summary", "earlyYears", "involvement", "laterLife", "uncertain", "portraitCaption"];
  const CARD_TEXT_KEYS = ["status", "position", "role"];
  const BIO_CATEGORIES = ["victim", "witness", "official", "accused"];
  const BIO_NONTRANSLATABLE_KEYS = ["birthDate", "deathDate", "height"];
  const BIO_LEGACY_KEYS = { earlyYears: "before", involvement: "inGroup", laterLife: "fate" };
  const BIO_MONTHS_GENITIVE = {
    января: 1, февраля: 2, марта: 3, апреля: 4, мая: 5, июня: 6,
    июля: 7, августа: 8, сентября: 9, октября: 10, ноября: 11, декабря: 12
  };

  function normalizeEditorVersion(value) {
    const s = String(value == null ? "" : value).trim();
    return VERSION_RE.test(s) ? s : BASELINE_EDITOR_VERSION;
  }

  function parseEditorVersion(value) {
    const match = VERSION_RE.exec(normalizeEditorVersion(value));
    return [Number(match[1]), Number(match[2]), Number(match[3])];
  }

  function compareEditorVersions(left, right) {
    const a = parseEditorVersion(left);
    const b = parseEditorVersion(right);
    for (let i = 0; i < 3; i++) {
      if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
    }
    return 0;
  }

  function isProjectVersionLocked(project) {
    if (!project) return false;
    return compareEditorVersions(EDITOR_VERSION, project.minEditorVersion) < 0;
  }

  function stampProjectVersion(project) {
    if (!project) return false;
    const current = normalizeEditorVersion(project.minEditorVersion);
    if (compareEditorVersions(EDITOR_VERSION, current) > 0) {
      project.minEditorVersion = EDITOR_VERSION;
      return true;
    }
    project.minEditorVersion = current;
    return false;
  }

  function validBioDate(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (year < 1 || year > 9999 || month < 1 || month > 12 || day < 1) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function normalizeBioDate(value) {
    const s = String(value == null ? "" : value).trim();
    if (!s) return "";
    let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (match && validBioDate(Number(match[1]), Number(match[2]), Number(match[3]))) return s;
    match = /^(\d{1,2})\s+([а-яё]+)\s+(\d{4})$/i.exec(s);
    if (match) {
      const month = BIO_MONTHS_GENITIVE[match[2].toLowerCase()];
      if (month) {
        const year = Number(match[3]), day = Number(match[1]);
        if (validBioDate(year, month, day)) {
          return String(year).padStart(4, "0") + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
        }
      }
    }
    return s;
  }

  function normalizeBioHeight(value) {
    const s = String(value == null ? "" : value).trim();
    if (!s) return "";
    const match = /^(\d+(?:[.,]\d+)?)\s*(?:см|cm)?$/i.exec(s);
    if (!match) return s;
    const number = Number(match[1].replace(",", "."));
    if (!Number.isFinite(number) || number <= 0) return s;
    return String(Math.round(number * 10) / 10).replace(/\.0$/, "");
  }

  function normalizeParticipantId(value) {
    const s = String(value == null ? "" : value).trim();
    if (!s) return "";
    const digits = s.replace(/\D/g, "");
    if (!digits || digits.length > 4) return "";
    return digits.padStart(4, "0");
  }

  function normalizeParticipantYear(value) {
    const digits = String(value == null ? "" : value).replace(/\D/g, "");
    if (digits.length !== 4) return "";
    const year = Number(digits);
    return year >= 1000 && year <= 9999 ? String(year) : "";
  }

  function fullDateParts(value) {
    const s = String(value == null ? "" : value).trim();
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!match) return null;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    if (!validBioDate(year, month, day)) return null;
    return { year, month, day };
  }

  function normalizeParticipantDate(value) {
    const normalized = normalizeBioDate(value);
    return fullDateParts(normalized) ? normalized : "";
  }

  function capitalizeParticipantText(value) {
    return String(value == null ? "" : value).replace(/(^|[\n;])(\s*)([a-zа-яё])/giu, (match, start, spaces, letter) =>
      start + spaces + letter.toUpperCase()
    );
  }

  function ageOnDate(birth, onDate) {
    const on = fullDateParts(onDate);
    if (!on) return null;
    const source = birth && typeof birth === "object" ? birth : {};
    const birthDate = fullDateParts(source.birthDate);
    let birthYear = normalizeParticipantYear(source.birthYear);
    if (!birthDate && !birthYear) {
      const legacy = String(source.birthDate == null ? "" : source.birthDate).trim();
      if (/^\d{4}$/.test(legacy)) birthYear = normalizeParticipantYear(legacy);
    }
    if (birthDate) {
      let age = on.year - birthDate.year;
      if (on.month < birthDate.month || (on.month === birthDate.month && on.day < birthDate.day)) age -= 1;
      if (age < 0) return null;
      return { min: age, max: age, exact: true };
    }
    if (!birthYear) return null;
    const max = on.year - Number(birthYear);
    if (max < 0) return null;
    return { min: Math.max(0, max - 1), max, exact: false };
  }

  function cardAge(card) {
    const data = card && typeof card === "object" ? card : {};
    return ageOnDate({ birthDate: data.birthDate, birthYear: data.birthYear }, data.firstInterrogationDate);
  }

  function biographyAgeAtDeath(bio) {
    const data = bio && typeof bio === "object" ? bio : {};
    return ageOnDate({ birthDate: data.birthDate, birthYear: "" }, data.deathDate);
  }

  const SECTION_KINDS = {
    book: {
      id: "book",
      get label() { return L("Папка"); },
      icon: "folder",
      canSheets: true,
      sheetKinds: ["sheet", "protocol", "document"],
      accept: ".pdf,application/pdf",
      acceptMime: ["application/pdf"],
      acceptExt: [".pdf"]
    },
    storage: {
      id: "storage",
      get label() { return L("Хранилище"); },
      icon: "storage",
      canSheets: false,
      accept: "",
      acceptMime: null,
      acceptExt: []
    }
  };

  const STORAGE_KINDS = {
    participants: {
      id: "participants",
      get label() { return L("Участники"); },
      icon: "participants",
      canSheets: true,
      sheetKinds: ["biography", "card"],
      accept: "",
      acceptMime: null,
      acceptExt: []
    },
    photo: {
      id: "photo",
      get label() { return L("Фотоматериалы"); },
      icon: "photos",
      canSheets: false,
      accept: "image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml,.svg",
      acceptMime: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"],
      acceptExt: [".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".svg"]
    },
    audio: {
      id: "audio",
      get label() { return L("Аудиоматериалы"); },
      icon: "audio",
      canSheets: false,
      accept: "audio/*,.mp3,.m4a,.ogg,.wav,.flac,.opus,.weba",
      acceptMime: [
        "audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/aac",
        "audio/ogg", "audio/wav", "audio/x-wav", "audio/flac", "audio/x-flac",
        "audio/opus", "audio/webm"
      ],
      acceptExt: [".mp3", ".m4a", ".ogg", ".wav", ".flac", ".opus", ".weba"]
    },
    video: {
      id: "video",
      get label() { return L("Видеоматериалы"); },
      icon: "video",
      canSheets: false,
      accept: "video/mp4,video/webm,.mp4,.webm",
      acceptMime: ["video/mp4", "video/webm"],
      acceptExt: [".mp4", ".webm"]
    },
    documents: {
      id: "documents",
      get label() { return L("Документы"); },
      icon: "documents",
      canSheets: false,
      accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.rtf,.odt,.ods,.odp,.csv,.md",
      acceptMime: [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-powerpoint",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain",
        "application/rtf",
        "application/vnd.oasis.opendocument.text",
        "application/vnd.oasis.opendocument.spreadsheet",
        "application/vnd.oasis.opendocument.presentation",
        "text/csv",
        "text/markdown"
      ],
      acceptExt: [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".rtf", ".odt", ".ods", ".odp", ".csv", ".md"]
    },
    scans: {
      id: "scans",
      get label() { return L("Сканы документов"); },
      icon: "scans",
      canSheets: false,
      accept: "image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml,.svg",
      acceptMime: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"],
      acceptExt: [".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".svg"]
    },
    tray: {
      id: "tray",
      get label() { return L("Лоток"); },
      icon: "tray",
      canSheets: false,
      accept: "",
      acceptMime: null,
      acceptExt: null
    }
  };

  const SECTION_KIND_LIST = ["book", "storage"];
  const STORAGE_KIND_LIST = ["participants", "photo", "audio", "video", "documents", "scans", "tray"];
  const FILE_STORAGE_ORDER = ["photo", "video", "audio", "documents", "scans", "tray"];

  const CATEGORIES = [
    { key: "uap", get label() { return L("UAP и НЛО"); } },
    { key: "poltergeist", get label() { return L("Полтергейст"); } },
    { key: "ghosts", get label() { return L("Призраки и фигуры"); } },
    { key: "cryptids", get label() { return L("Криптиды"); } },
    { key: "places", get label() { return L("Аномальные места"); } },
    { key: "sounds", get label() { return L("Звуки и свет"); } },
    { key: "religious", get label() { return L("Религиозные проявления / видения"); } },
    { key: "urban", get label() { return L("Городские легенды"); } },
    { key: "time", get label() { return L("Провалы во времени"); } },
    { key: "tech", get label() { return L("Сбои техники"); } },
    { key: "science", get label() { return L("Наука и объяснения"); } },
    { key: "other", get label() { return L("Другое"); } }
  ];

  const LEVELS = [
    { value: 1, get label() { return L("1 · локальное"); } },
    { value: 2, get label() { return L("2 · заметное"); } },
    { value: 3, get label() { return L("3 · резонансное"); } },
    { value: 4, get label() { return L("4 · легендарное"); } }
  ];

  function langLabel(code) {
    const row = LANGS.find((l) => l.code === code);
    return row ? row.label : code || "";
  }

  function hasLang(code) {
    return LANGS.some((l) => l.code === code);
  }

  function sectionKind(id) {
    return SECTION_KINDS[id] || SECTION_KINDS.book;
  }

  function storageKind(id) {
    return STORAGE_KINDS[id] || null;
  }

  function sectionConfig(section) {
    if (!section) return SECTION_KINDS.book;
    if (section.kind === "storage") return STORAGE_KINDS[section.storageKind] || STORAGE_KINDS.participants;
    if (STORAGE_KINDS[section.kind]) return STORAGE_KINDS[section.kind];
    return SECTION_KINDS[section.kind] || SECTION_KINDS.book;
  }

  function isFileAllowed(kindOrSection, file) {
    let cfg;
    if (kindOrSection && typeof kindOrSection === "object") cfg = sectionConfig(kindOrSection);
    else cfg = STORAGE_KINDS[kindOrSection] || SECTION_KINDS[kindOrSection] || SECTION_KINDS.book;
    if (cfg.id === "tray") return true;
    const mime = String(file && file.type || "").toLowerCase();
    const ext = (String(file && file.name || "").toLowerCase().match(/\.[^.]+$/) || [""])[0];
    if (cfg.acceptMime && cfg.acceptMime.includes(mime)) return true;
    if (cfg.acceptExt && cfg.acceptExt.includes(ext)) return true;
    return false;
  }

  function createTextBlock(text) {
    return { id: U.uid("blk"), type: "text", text: String(text == null ? "" : text) };
  }

  function createImageBlock() {
    return { id: U.uid("blk"), type: "images", layout: "single", items: [] };
  }

  function createLink() {
    return { id: U.uid("lnk"), title: "", url: "" };
  }

  function createSheet(title) {
    return {
      id: U.uid("sht"),
      type: "sheet",
      title: String(title == null ? "" : title),
      blocks: [createTextBlock()],
      links: [],
      translations: {}
    };
  }

  function createBiographySheet(title) {
    const bio = {};
    for (const key of BIO_TEXT_KEYS) bio[key] = "";
    bio.portraitFileId = "";
    bio.category = "";
    bio.idCode = "";
    return {
      id: U.uid("sht"),
      type: "sheet",
      kind: "biography",
      title: String(title == null ? "" : title),
      bio,
      blocks: [],
      links: [],
      translations: {}
    };
  }

  function createCardSheet(title) {
    const card = {};
    for (const key of CARD_TEXT_KEYS) card[key] = "";
    card.idCode = "";
    card.category = "";
    card.birthDate = "";
    card.birthYear = "";
    card.firstInterrogationDate = "";
    return {
      id: U.uid("sht"),
      type: "sheet",
      kind: "card",
      title: String(title == null ? "" : title),
      card,
      blocks: [],
      links: [],
      translations: {}
    };
  }

  function protocolPages(sheet) {
    return sheet && sheet.protocol && Array.isArray(sheet.protocol.pages) ? sheet.protocol.pages : [];
  }

  function documentPages(sheet) {
    return sheet && Array.isArray(sheet.pages) ? sheet.pages : [];
  }

  function sheetPages(sheet) {
    if (!sheet) return [];
    if (sheet.kind === "protocol") return protocolPages(sheet);
    if (sheet.kind === "document") return documentPages(sheet);
    return [];
  }

  function pageMissing(page) {
    return Boolean(page && page.missing === true);
  }

  function pageTextBlock(sheet, page) {
    if (!sheet || !page) return null;
    return (sheet.blocks || []).find((block) => block && block.type === "text" && block.id === page.blockId) || null;
  }

  function pageForm(page) {
    return page && page.form && typeof page.form === "object" && page.form.templateId ? page.form : null;
  }

  function pageFieldBlock(sheet, page, fieldId) {
    const form = pageForm(page);
    if (!sheet || !form || !form.fields) return null;
    const blockId = form.fields[fieldId];
    if (!blockId) return null;
    return (sheet.blocks || []).find((block) => block && block.type === "text" && block.id === blockId) || null;
  }

  function pageFieldBlocks(sheet, page) {
    const form = pageForm(page);
    if (!sheet || !form || !form.fields) return [];
    const out = [];
    for (const fieldId of Object.keys(form.fields)) {
      const block = pageFieldBlock(sheet, page, fieldId);
      if (block) out.push({ fieldId, block });
    }
    return out;
  }

  function pageBlockIds(page) {
    const ids = [];
    if (page && typeof page.blockId === "string" && page.blockId) ids.push(page.blockId);
    const form = pageForm(page);
    if (form && form.fields) {
      for (const blockId of Object.values(form.fields)) {
        if (typeof blockId === "string" && blockId && !ids.includes(blockId)) ids.push(blockId);
      }
    }
    return ids;
  }

  function removeBlocksByIds(sheet, ids) {
    if (!sheet || !Array.isArray(ids) || !ids.length) return;
    const remove = new Set(ids);
    sheet.blocks = (sheet.blocks || []).filter((block) => !block || !remove.has(block.id));
    for (const translation of Object.values(sheet.translations || {})) {
      if (!translation || !translation.blocks) continue;
      for (const blockId of remove) delete translation.blocks[blockId];
    }
  }

  function removePageBlocks(sheet, page) {
    removeBlocksByIds(sheet, pageBlockIds(page));
  }

  function protocolPageMissing(page) {
    return pageMissing(page);
  }

  function protocolPageTextBlock(sheet, page) {
    return pageTextBlock(sheet, page);
  }

  function protocolPageForm(page) {
    return pageForm(page);
  }

  function protocolPageFieldBlock(sheet, page, fieldId) {
    return pageFieldBlock(sheet, page, fieldId);
  }

  function protocolPageFieldBlocks(sheet, page) {
    return pageFieldBlocks(sheet, page);
  }

  function protocolPageBlockIds(page) {
    return pageBlockIds(page);
  }

  function hasOwn(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function resolveFormTemplate(templateId, templateVersion) {
    const F = NS.forms;
    const id = String(templateId == null ? "" : templateId);
    if (!id || !F || typeof F.get !== "function") return null;
    const version = Math.max(1, Number(templateVersion) || 1);
    let template = null;
    try {
      template = F.get(id, version);
    } catch (error) {
      template = null;
    }
    if (!template || String(template.id || "") !== id) return null;
    // Старый реестр мог проигнорировать версию: требуем точное совпадение.
    if (Math.max(1, Number(template.version) || 1) !== version) return null;
    return template;
  }

  function formValuesForTemplate(template, values) {
    const input = values && typeof values === "object" && !Array.isArray(values) ? values : {};
    const allowed = (template.fields || []).map((field) => String(field.id));
    const unknown = Object.keys(input).filter((fieldId) => !allowed.includes(fieldId));
    if (unknown.length) {
      throw new Error(
        L("Неизвестные поля бланка: ") + unknown.join(", ") +
        L(". Допустимые поля: ") + allowed.join(", ")
      );
    }
    return input;
  }

  function copyBlockTranslation(sheet, fromId, toId) {
    if (!sheet || !fromId || !toId || fromId === toId) return;
    for (const translation of Object.values(sheet.translations || {})) {
      if (!translation || !translation.blocks || typeof translation.blocks[fromId] !== "string") continue;
      if (typeof translation.blocks[toId] !== "string") translation.blocks[toId] = translation.blocks[fromId];
    }
  }

  function cloneTextBlockWithTranslations(sheet, block) {
    const clone = createTextBlock(block.text);
    sheet.blocks = sheet.blocks || [];
    sheet.blocks.push(clone);
    copyBlockTranslation(sheet, block.id, clone.id);
    return clone;
  }

  function normalizeArchivalRef(raw) {
    const x = raw && typeof raw === "object" ? raw : {};
    const toNumber = (value) => {
      if (value == null || value === "") return null;
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    };
    return {
      sheet: String(x.sheet == null ? "" : x.sheet),
      from: toNumber(x.from),
      to: toNumber(x.to)
    };
  }

  function normalizeDocumentMeta(raw) {
    const d = raw && typeof raw === "object" ? raw : {};
    const source = d.source && typeof d.source === "object" ? d.source : {};
    const meta = {
      schema: 1,
      key: String(d.key == null ? "" : d.key),
      volume: String(d.volume == null ? "" : d.volume),
      originLang: hasLang(d.originLang) ? d.originLang : "",
      docType: String(d.docType == null ? "" : d.docType),
      subtype: String(d.subtype == null ? "" : d.subtype),
      archivalRef: normalizeArchivalRef(d.archivalRef),
      dateText: String(d.dateText == null ? "" : d.dateText),
      dateNormalized: String(d.dateNormalized == null ? "" : d.dateNormalized),
      author: String(d.author == null ? "" : d.author),
      institution: String(d.institution == null ? "" : d.institution),
      source: {
        ruUrl: String(source.ruUrl == null ? "" : source.ruUrl),
        enUrl: String(source.enUrl == null ? "" : source.enUrl),
        retrievedAt: String(source.retrievedAt == null ? "" : source.retrievedAt),
        note: String(source.note == null ? "" : source.note)
      },
      rights: String(d.rights == null ? "" : d.rights),
      aliases: (Array.isArray(d.aliases) ? d.aliases : []).filter((item) => typeof item === "string" && item),
      aggregate: Boolean(d.aggregate),
      notes: String(d.notes == null ? "" : d.notes)
    };
    const known = new Set([
      "schema", "key", "volume", "originLang", "docType", "subtype", "archivalRef",
      "dateText", "dateNormalized", "author", "institution", "source", "rights",
      "aliases", "aggregate", "notes"
    ]);
    for (const key of Object.keys(d)) {
      if (!known.has(key)) meta[key] = d[key];
    }
    return meta;
  }

  function sheetOriginLang(sheet, project) {
    if (sheet && sheet.kind === "document") {
      const lang = sheet.document && sheet.document.originLang;
      if (hasLang(lang)) return lang;
    }
    return project && hasLang(project.originLang) ? project.originLang : "ru";
  }

  function createDocumentSheet(title, document) {
    return {
      id: U.uid("sht"),
      type: "sheet",
      kind: "document",
      title: String(title == null ? "" : title),
      document: normalizeDocumentMeta(document),
      pages: [],
      blocks: [],
      links: [],
      translations: {}
    };
  }

  function createDocumentPage(sheet, options) {
    if (!sheet || sheet.kind !== "document") throw new Error(L("Лист «Документ» не найден."));
    const o = options && typeof options === "object" ? options : {};
    const scanFileId = String(o.scanFileId || "");
    const scanWidth = Math.max(0, Number(o.scanWidth) || 0);
    const scanHeight = Math.max(0, Number(o.scanHeight) || 0);
    sheet.blocks = Array.isArray(sheet.blocks) ? sheet.blocks : [];
    sheet.pages = Array.isArray(sheet.pages) ? sheet.pages : [];
    const page = {
      id: U.uid("pg"),
      label: String(o.label == null ? "" : o.label),
      side: o.side === "recto" || o.side === "verso" ? o.side : "",
      sourceAnchor: String(o.sourceAnchor == null ? "" : o.sourceAnchor)
    };
    if (o.missing === true) {
      page.scanFileId = "";
      page.scanWidth = scanWidth;
      page.scanHeight = scanHeight;
      page.scanStatus = "none";
      page.textStatus = "none";
      page.sourceTextHash = "";
      page.missing = true;
      page.missingLabel = String(o.missingLabel == null ? "" : o.missingLabel);
      sheet.pages.push(page);
      return page;
    }
    const text = o.text == null ? "" : String(o.text);
    const hasText = text.length > 0;
    const requestedStatus = ["transcribed", "pending", "none", "illegible"].includes(o.textStatus)
      ? o.textStatus
      : "";
    const shouldCreateBlock = requestedStatus === "transcribed" || hasText || !requestedStatus;
    page.scanFileId = scanFileId;
    page.scanWidth = scanWidth;
    page.scanHeight = scanHeight;
    page.scanStatus = ["present", "pending", "missing", "none"].includes(o.scanStatus)
      ? o.scanStatus
      : (scanFileId ? "present" : "none");
    if (shouldCreateBlock) {
      const block = createTextBlock(text);
      sheet.blocks.push(block);
      page.blockId = block.id;
    }
    page.textStatus = requestedStatus || (hasText ? "transcribed" : "none");
    page.sourceTextHash = String(o.sourceTextHash == null ? "" : o.sourceTextHash);
    sheet.pages.push(page);
    return page;
  }

  function replaceDocumentPages(sheet, pages) {
    if (!sheet || sheet.kind !== "document") throw new Error(L("Лист «Документ» не найден."));
    // Заменяем содержимое целиком: старые блоки страниц и их переводы не сохраняем.
    sheet.blocks = [];
    for (const translation of Object.values(sheet.translations || {})) {
      if (translation && translation.blocks) translation.blocks = {};
    }
    sheet.pages = [];
    for (const spec of (Array.isArray(pages) ? pages : [])) {
      const raw = spec && typeof spec === "object" ? spec : {};
      const page = createDocumentPage(sheet, raw);
      if (pageMissing(page)) continue;
      if (raw.form && typeof raw.form === "object" && typeof raw.form.templateId === "string" && raw.form.templateId) {
        const templateId = String(raw.form.templateId);
        const version = Math.max(1, Number(raw.form.templateVersion) || 1);
        const template = resolveFormTemplate(templateId, version);
        if (template) {
          const values = raw.form.values && typeof raw.form.values === "object" ? raw.form.values : {};
          setPageForm(sheet, page, template, values);
        } else {
          removePageBlocks(sheet, page);
          delete page.blockId;
          const fields = raw.form.fields && typeof raw.form.fields === "object"
            ? Object.assign({}, raw.form.fields) : {};
          page.form = { templateId, templateVersion: version, fields };
          page.textStatus = "none";
        }
      }
    }
    return documentPages(sheet);
  }

  function createProtocolFormPage(sheet, template, scanFileId, scanWidth, scanHeight, values) {
    if (!template || !Array.isArray(template.fields)) throw new Error("Бланк не найден.");
    const input = formValuesForTemplate(template, values);
    const form = {
      templateId: String(template.id || ""),
      templateVersion: Math.max(1, Number(template.version) || 1),
      fields: {}
    };
    sheet.blocks = sheet.blocks || [];
    sheet.protocol = sheet.protocol && typeof sheet.protocol === "object" ? sheet.protocol : { pages: [] };
    sheet.protocol.pages = Array.isArray(sheet.protocol.pages) ? sheet.protocol.pages : [];
    for (const field of template.fields) {
      const block = createTextBlock(input[field.id] == null ? "" : String(input[field.id]));
      sheet.blocks.push(block);
      form.fields[field.id] = block.id;
    }
    const page = {
      id: U.uid("pg"),
      scanFileId: String(scanFileId || ""),
      scanWidth: Math.max(0, Number(scanWidth) || 0),
      scanHeight: Math.max(0, Number(scanHeight) || 0),
      form
    };
    sheet.protocol.pages.push(page);
    return page;
  }

  function setPageForm(sheet, page, template, values) {
    if (!sheet || !page) throw new Error(L("Страница не найдена."));
    if (pageMissing(page)) throw new Error(L("Страница отсутствует: форму применить нельзя."));
    if (!template || !Array.isArray(template.fields)) throw new Error(L("Бланк не найден."));
    const input = formValuesForTemplate(template, values);
    const templateId = String(template.id || "");
    const templateVersion = Math.max(1, Number(template.version) || 1);
    const previous = pageForm(page);
    const oldIds = pageBlockIds(page);
    sheet.blocks = sheet.blocks || [];
    const fields = {};
    const used = new Set();
    if (previous &&
      String(previous.templateId) === templateId &&
      Math.max(1, Number(previous.templateVersion) || 1) === templateVersion &&
      previous.fields && typeof previous.fields === "object") {
      // Та же форма: блоки не пересоздаём, переводы сохраняются.
      const templateFieldIds = template.fields.map((field) => String(field.id));
      const fieldIds = templateFieldIds.slice();
      for (const fieldId of Object.keys(previous.fields)) {
        if (!fieldIds.includes(fieldId)) fieldIds.push(fieldId);
      }
      for (const fieldId of fieldIds) {
        const previousBlockId = typeof previous.fields[fieldId] === "string" ? previous.fields[fieldId] : "";
        let block = previousBlockId
          ? sheet.blocks.find((item) => item && item.type === "text" && item.id === previousBlockId) || null
          : null;
        if (block && used.has(block.id)) {
          block = cloneTextBlockWithTranslations(sheet, block);
        } else if (!block && templateFieldIds.includes(fieldId)) {
          block = createTextBlock("");
          sheet.blocks.push(block);
        }
        if (!block) {
          fields[fieldId] = previousBlockId;
          if (previousBlockId) used.add(previousBlockId);
          continue;
        }
        if (hasOwn(input, fieldId)) block.text = String(input[fieldId] == null ? "" : input[fieldId]);
        used.add(block.id);
        fields[fieldId] = block.id;
      }
    } else {
      // Смена шаблона/версии: общие fieldId переиспользуют свои блоки и переводы.
      const previousFields = previous && previous.fields && typeof previous.fields === "object"
        ? previous.fields : {};
      for (const field of template.fields) {
        const fieldId = String(field.id);
        const previousBlockId = typeof previousFields[fieldId] === "string" ? previousFields[fieldId] : "";
        let block = previousBlockId
          ? sheet.blocks.find((item) => item && item.type === "text" && item.id === previousBlockId) || null
          : null;
        if (block && used.has(block.id)) {
          block = cloneTextBlockWithTranslations(sheet, block);
        } else if (!block) {
          block = createTextBlock(hasOwn(input, fieldId) && input[fieldId] != null ? String(input[fieldId]) : "");
          sheet.blocks.push(block);
        }
        if (block && hasOwn(input, fieldId)) block.text = String(input[fieldId] == null ? "" : input[fieldId]);
        used.add(block.id);
        fields[fieldId] = block.id;
      }
    }
    page.form = { templateId, templateVersion, fields };
    delete page.blockId;
    const keep = new Set(used);
    for (const blockId of Object.values(fields)) {
      if (typeof blockId === "string" && blockId) keep.add(blockId);
    }
    removeBlocksByIds(sheet, oldIds.filter((blockId) => !keep.has(blockId)));
    return page;
  }

  function setProtocolPageForm(sheet, page, template, values) {
    if (!page) throw new Error(L("Страница протокола не найдена."));
    return setPageForm(sheet, page, template, values);
  }

  function createProtocolPage(sheet, scanFileId, scanWidth, scanHeight) {
    const block = createTextBlock("");
    sheet.blocks = sheet.blocks || [];
    sheet.blocks.push(block);
    sheet.protocol = sheet.protocol && typeof sheet.protocol === "object" ? sheet.protocol : { pages: [] };
    sheet.protocol.pages = Array.isArray(sheet.protocol.pages) ? sheet.protocol.pages : [];
    const page = {
      id: U.uid("pg"),
      scanFileId: String(scanFileId || ""),
      blockId: block.id,
      scanWidth: Math.max(0, Number(scanWidth) || 0),
      scanHeight: Math.max(0, Number(scanHeight) || 0)
    };
    sheet.protocol.pages.push(page);
    return page;
  }

  function createMissingProtocolPage(sheet, label, scanWidth, scanHeight) {
    sheet.protocol = sheet.protocol && typeof sheet.protocol === "object" ? sheet.protocol : { pages: [] };
    sheet.protocol.pages = Array.isArray(sheet.protocol.pages) ? sheet.protocol.pages : [];
    const page = {
      id: U.uid("pg"),
      scanFileId: "",
      scanWidth: Math.max(0, Number(scanWidth) || 0),
      scanHeight: Math.max(0, Number(scanHeight) || 0),
      missing: true,
      missingLabel: String(label == null ? "" : label)
    };
    sheet.protocol.pages.push(page);
    return page;
  }

  function createProtocolSheet(title) {
    const sheet = {
      id: U.uid("sht"),
      type: "sheet",
      kind: "protocol",
      title: String(title == null ? "" : title),
      blocks: [],
      links: [],
      translations: {},
      protocol: { pages: [] }
    };
    createProtocolPage(sheet);
    return sheet;
  }

  function countProtocolSheets(project) {
    let n = 0;
    for (const node of (project.nodes || [])) {
      if (node.type === "sheet" && node.kind === "protocol") n += 1;
      if (node.type === "section") {
        for (const child of (node.children || [])) {
          if (child.type === "sheet" && child.kind === "protocol") n += 1;
        }
      }
    }
    return n;
  }

  function addProtocolSheet(project, sectionId, title) {
    project.nodes = project.nodes || [];
    const sheet = createProtocolSheet(title || L("Протокол") + " " + (countProtocolSheets(project) + 1));
    if (sectionId) {
      const parent = findNode(project, sectionId);
      if (parent && parent.node.type === "section" && sectionConfig(parent.node).canSheets) {
        parent.node.children = parent.node.children || [];
        parent.node.children.push(sheet);
        return sheet;
      }
    }
    project.nodes.push(sheet);
    return sheet;
  }

  function countDocumentSheets(project) {
    let n = 0;
    for (const node of (project.nodes || [])) {
      if (node.type === "sheet" && node.kind === "document") n += 1;
      if (node.type === "section") {
        for (const child of (node.children || [])) {
          if (child.type === "sheet" && child.kind === "document") n += 1;
        }
      }
    }
    return n;
  }

  function addDocumentSheet(project, sectionId, title) {
    project.nodes = project.nodes || [];
    const sheet = createDocumentSheet(title || L("Документ") + " " + (countDocumentSheets(project) + 1));
    if (sectionId) {
      const parent = findNode(project, sectionId);
      if (parent && parent.node.type === "section") {
        const cfg = sectionConfig(parent.node);
        if (cfg.canSheets && cfg.id !== "participants") {
          parent.node.children = parent.node.children || [];
          parent.node.children.push(sheet);
          return sheet;
        }
      }
    }
    project.nodes.push(sheet);
    return sheet;
  }

  function removeProtocolPage(sheet, pageId) {
    const pages = protocolPages(sheet);
    const index = pages.findIndex((page) => page && page.id === pageId);
    if (index < 0) return null;
    const page = pages.splice(index, 1)[0];
    removePageBlocks(sheet, page);
    return page;
  }

  function createSection(kind, title, storageKindId) {
    let kindId = kind;
    let profileId = storageKindId;
    if (STORAGE_KINDS[kindId] && kindId !== "storage") {
      profileId = kindId;
      kindId = "storage";
    }
    const typeCfg = SECTION_KINDS[kindId] || SECTION_KINDS.book;
    if (typeCfg.id === "storage") {
      const profile = STORAGE_KINDS[profileId] || STORAGE_KINDS.participants;
      return {
        id: U.uid("sec"),
        type: "section",
        kind: "storage",
        storageKind: profile.id,
        title: profile.label,
        children: [],
        files: []
      };
    }
    return {
      id: U.uid("sec"),
      type: "section",
      kind: "book",
      title: String(title == null ? "" : title),
      children: [],
      files: []
    };
  }

  function createProject(options) {
    const o = options || {};
    const template = TEMPLATE_IDS.includes(o.template) ? o.template : "blank";
    const originLang = hasLang(o.originLang) ? o.originLang : "en";
    const fallbackTitle = template === "case" ? L("Новое дело") : L("Новый проект");
    return {
      id: U.uid("prj"),
      title: String(o.title || fallbackTitle).trim() || fallbackTitle,
      template,
      originLang,
      minEditorVersion: EDITOR_VERSION,
      participantSeq: 0,
      nodes: [],
      log: [],
      rev: 0,
      createdAt: null,
      updatedAt: null
    };
  }

  function countSheets(project) {
    let n = 0;
    for (const node of (project.nodes || [])) {
      if (node.type === "sheet") n += 1;
      if (node.type === "section") n += (node.children || []).filter((c) => c.type === "sheet").length;
    }
    return n;
  }

  function findStorageSection(project, storageKindId) {
    const profile = STORAGE_KINDS[storageKindId] || null;
    if (!profile) return null;
    for (const node of ((project && project.nodes) || [])) {
      if (!node || node.type !== "section") continue;
      if (node.kind === "storage" && (node.storageKind || "participants") === profile.id) return node;
      if (node.kind === profile.id) return node;
    }
    return null;
  }

  function addSection(project, kind, title, storageKindId) {
    let kindId = kind;
    let profileId = storageKindId;
    if (STORAGE_KINDS[kindId] && kindId !== "storage") {
      profileId = kindId;
      kindId = "storage";
    }
    if (kindId === "storage") {
      const existing = findStorageSection(project, profileId || "participants");
      if (existing) return existing;
      const node = createSection("storage", null, profileId);
      project.nodes = project.nodes || [];
      project.nodes.push(node);
      return node;
    }
    const nodes = project.nodes || [];
    const sameKind = nodes.filter((node) => node.type === "section" && node.kind === "book").length;
    const node = createSection("book", title || L("Папка ") + (sameKind + 1));
    project.nodes = nodes;
    project.nodes.push(node);
    return node;
  }

  function addStorageSection(project, storageKindId) {
    return addSection(project, "storage", null, storageKindId);
  }

  function addSheet(project, sectionId, title) {
    project.nodes = project.nodes || [];
    const sheet = createSheet(title || L("Лист ") + (countSheets(project) + 1));
    if (sectionId) {
      const parent = findNode(project, sectionId);
      if (parent && parent.node.type === "section" && sectionConfig(parent.node).canSheets) {
        parent.node.children = parent.node.children || [];
        parent.node.children.push(sheet);
        return sheet;
      }
    }
    project.nodes.push(sheet);
    return sheet;
  }

  function participantSheetIdCode(sheet) {
    if (!sheet) return "";
    if (sheet.kind === "biography") return normalizeParticipantId((sheet.bio || {}).idCode);
    if (sheet.kind === "card") return normalizeParticipantId((sheet.card || {}).idCode);
    return "";
  }

  function nextParticipantId(project) {
    let max = 0;
    const add = (sheet) => {
      const code = participantSheetIdCode(sheet);
      if (code) max = Math.max(max, Number(code) || 0);
    };
    for (const node of (project && project.nodes) || []) {
      if (node.type === "sheet") add(node);
      if (node.type === "section") {
        for (const child of (node.children || [])) add(child);
      }
    }
    // ID участника — постоянный идентификатор: удаление карточки не должно
    // освобождать её номер для следующего человека. Кроме текущих карточек
    // учитываем сохранённый высокий watermark participantSeq, чтобы не выдать
    // заново даже номер последней удалённой записи.
    const stored = Number(project && project.participantSeq);
    if (Number.isInteger(stored) && stored > max) max = stored;
    if (max < 9999) {
      const next = max + 1;
      if (project) project.participantSeq = next;
      return String(next).padStart(4, "0");
    }
    throw new Error(L("Свободные ID участников закончились."));
  }

  function addBiographySheet(project, sectionId, title) {
    project.nodes = project.nodes || [];
    const sheet = createBiographySheet(title || L("Новый человек"));
    if (!sheet.bio.idCode) sheet.bio.idCode = nextParticipantId(project);
    if (sectionId) {
      const parent = findNode(project, sectionId);
      if (parent && parent.node.type === "section" && sectionConfig(parent.node).canSheets) {
        parent.node.children = parent.node.children || [];
        parent.node.children.push(sheet);
        return sheet;
      }
    }
    project.nodes.push(sheet);
    return sheet;
  }

  function addCardSheet(project, sectionId, title) {
    project.nodes = project.nodes || [];
    const sheet = createCardSheet(title || L("Новый человек"));
    if (!sheet.card.idCode) sheet.card.idCode = nextParticipantId(project);
    if (sectionId) {
      const parent = findNode(project, sectionId);
      if (parent && parent.node.type === "section" && sectionConfig(parent.node).canSheets) {
        parent.node.children = parent.node.children || [];
        parent.node.children.push(sheet);
        return sheet;
      }
    }
    project.nodes.push(sheet);
    return sheet;
  }

  function findNode(project, id) {
    for (const node of (project.nodes || [])) {
      if (node.id === id) return { node, parent: null, root: true };
      if (node.type === "section") {
        for (const child of (node.children || [])) {
          if (child.id === id) return { node: child, parent: node, root: false };
        }
      }
    }
    return null;
  }

  function removeNode(project, id) {
    const found = findNode(project, id);
    if (!found) return null;
    const list = found.parent ? found.parent.children : project.nodes;
    if (!Array.isArray(list)) return null;
    const index = list.indexOf(found.node);
    if (index < 0) return null;
    list.splice(index, 1);
    return found;
  }

  function findFile(project, fileId) {
    for (const node of (project.nodes || [])) {
      if (node.type !== "section") continue;
      for (const file of (node.files || [])) {
        if (file.id === fileId) return { file, section: node };
      }
    }
    return null;
  }

  function dropCaptionTranslations(sheet, blockId) {
    if (!sheet || !sheet.translations) return;
    const prefix = String(blockId) + ":";
    for (const record of Object.values(sheet.translations)) {
      if (!record || !record.captions || typeof record.captions !== "object") continue;
      for (const key of Object.keys(record.captions)) {
        if (key.startsWith(prefix)) delete record.captions[key];
      }
    }
  }

  function shiftCaptionTranslations(sheet, blockId, removedIndex) {
    if (!sheet || !sheet.translations || !Number.isInteger(removedIndex) || removedIndex < 0) return;
    const prefix = String(blockId) + ":";
    for (const record of Object.values(sheet.translations)) {
      if (!record || !record.captions || typeof record.captions !== "object") continue;
      const next = {};
      for (const [key, value] of Object.entries(record.captions)) {
        if (!key.startsWith(prefix)) {
          next[key] = value;
          continue;
        }
        const tail = key.slice(prefix.length);
        if (!/^\d+$/.test(tail)) {
          next[key] = value;
          continue;
        }
        const index = Number(tail);
        if (index < removedIndex) next[key] = value;
        else if (index > removedIndex) next[prefix + (index - 1)] = value;
      }
      record.captions = next;
    }
  }

  function removeFile(project, fileId) {
    let removed = null;
    let section = null;
    for (const node of (project.nodes || [])) {
      if (node.type !== "section") continue;
      const files = node.files || [];
      const index = files.findIndex((file) => file.id === fileId);
      if (index >= 0) {
        removed = files.splice(index, 1)[0];
        section = node;
        break;
      }
    }
    if (!removed) return null;

    const prune = (sheet) => {
      if (sheet.bio && sheet.bio.portraitFileId === fileId) {
        sheet.bio.portraitFileId = "";
      }
      for (const page of sheetPages(sheet)) {
        if (page && page.scanFileId === fileId) page.scanFileId = "";
      }
      const blocks = sheet.blocks || [];
      const next = [];
      for (const block of blocks) {
        if (block.type !== "images") {
          next.push(block);
          continue;
        }
        const items = block.items || [];
        const had = items.some((item) => item.fileId === fileId);
        if (!had) {
          next.push(block);
          continue;
        }
        const removedIndexes = [];
        block.items = items.filter((item, index) => {
          if (item.fileId === fileId) {
            removedIndexes.push(index);
            return false;
          }
          return true;
        });
        if (block.layout === "pair" && block.items.length < 2) block.layout = "single";
        if (block.items.length) {
          for (const index of removedIndexes.slice().sort((a, b) => b - a)) {
            shiftCaptionTranslations(sheet, block.id, index);
          }
          next.push(block);
        } else {
          dropCaptionTranslations(sheet, block.id);
        }
      }
      sheet.blocks = next;
    };

    for (const node of (project.nodes || [])) {
      if (node.type === "sheet") prune(node);
      if (node.type === "section") {
        for (const child of (node.children || [])) {
          if (child.type === "sheet") prune(child);
        }
      }
    }

    return { file: removed, section };
  }

  function findPhotoFiles(project) {
    const out = [];
    for (const node of (project.nodes || [])) {
      if (node.type === "section" && sectionConfig(node).id === "photo") {
        for (const file of (node.files || [])) out.push({ file, section: node });
      }
    }
    return out;
  }

  function findScanFiles(project) {
    const out = [];
    for (const node of (project.nodes || [])) {
      if (node.type === "section" && sectionConfig(node).id === "scans") {
        for (const file of (node.files || [])) out.push({ file, section: node });
      }
    }
    return out;
  }

  function ensurePhotoSection(project) {
    return ensureSection(project, "photo");
  }

  function ensureScanSection(project) {
    return ensureSection(project, "scans");
  }

  function ensureSection(project, kind) {
    const wanted = kind === "book" ? "book" : (STORAGE_KINDS[kind] ? kind : "participants");
    for (const node of (project.nodes || [])) {
      if (node.type !== "section") continue;
      if (sectionConfig(node).id === wanted) return node;
    }
    return wanted === "book" ? addSection(project, "book") : addStorageSection(project, wanted);
  }

  function createSpecial(kind) {
    if (kind === "author") {
      return {
        id: U.uid("spc"),
        type: "special",
        kind: "author",
        title: L("Автор"),
        data: { name: "", email: "", phone: "", consent: false }
      };
    }
    return {
      id: U.uid("spc"),
      type: "special",
      kind: "general",
      title: L("Общие данные"),
      data: {
        title: "",
        excerpt: "",
        body: "",
        cat: "",
        level: 2,
        eventDate: "",
        place: "",
        lat: null,
        lon: null,
        consequences: "",
        source: ""
      },
      translations: {}
    };
  }

  function findSpecial(project, kind) {
    return (project.nodes || []).find((node) =>
      node.type === "special" && node.kind === kind) || null;
  }

  function orderSpecials(nodes) {
    const list = nodes || [];
    const author = list.find((node) => node.type === "special" && node.kind === "author");
    const general = list.find((node) => node.type === "special" && node.kind === "general");
    if (!author && !general) return list.slice();
    return [
      author,
      general,
      ...list.filter((node) => node !== author && node !== general)
    ].filter(Boolean);
  }

  function orderedSectionsForDisplay(project) {
    const list = ((project && project.nodes) || [])
      .map((node, index) => ({ node, index }))
      .filter((item) => item.node && item.node.type === "section");
    const group = (node) => {
      const cfg = sectionConfig(node);
      if (cfg.id === "participants") return 0;
      if (node.kind === "book") return 1;
      return 2;
    };
    const fileRank = (node) => {
      const rank = FILE_STORAGE_ORDER.indexOf(sectionConfig(node).id);
      return rank < 0 ? FILE_STORAGE_ORDER.length : rank;
    };
    list.sort((a, b) => {
      const ag = group(a.node);
      const bg = group(b.node);
      if (ag !== bg) return ag - bg;
      if (ag === 2) {
        const ar = fileRank(a.node);
        const br = fileRank(b.node);
        if (ar !== br) return ar - br;
      }
      return a.index - b.index;
    });
    return list.map((item) => item.node);
  }

  function orderedNodesForDisplay(project) {
    const nodes = (project && project.nodes) || [];
    const sections = orderedSectionsForDisplay(project);
    const specials = orderSpecials(nodes.filter((node) => node && node.type === "special"));
    const sheets = nodes.filter((node) => node && node.type === "sheet");
    const participants = sections.filter((node) => sectionConfig(node).id === "participants");
    const books = sections.filter((node) => node.kind === "book");
    const storages = sections.filter((node) => node.kind !== "book" && sectionConfig(node).id !== "participants");
    return [...specials, ...participants, ...books, ...sheets, ...storages];
  }

  function addSpecial(project, kind) {
    if (kind !== "author" && kind !== "general") return null;
    if (findSpecial(project, kind)) return null;
    const node = createSpecial(kind);
    project.nodes = project.nodes || [];
    project.nodes.push(node);
    project.nodes = orderSpecials(project.nodes);
    return node;
  }

  function normalizeFile(raw) {
    const f = raw && typeof raw === "object" ? raw : {};
    const variants = (Array.isArray(f.variants) ? f.variants : [])
      .filter((item) => item && typeof item === "object" && typeof item.id === "string" && item.id)
      .map((item) => ({
        id: item.id,
        mime: String(item.mime == null ? "" : item.mime),
        size: Math.max(0, Number(item.size) || 0),
        width: Math.max(0, Number(item.width) || 0),
        height: Math.max(0, Number(item.height) || 0)
      }))
      .sort((a, b) => a.width - b.width);
    const displayId = typeof f.displayId === "string" && f.displayId
      ? f.displayId
      : (variants.length ? variants[variants.length - 1].id : null);
    return {
      id: typeof f.id === "string" && f.id ? f.id : U.uid("file"),
      name: String(f.name == null ? L("Файл") : f.name),
      mime: String(f.mime == null ? "" : f.mime),
      size: Math.max(0, Number(f.size) || 0),
      displayId,
      variants,
      width: Math.max(0, Number(f.width) || 0),
      height: Math.max(0, Number(f.height) || 0)
    };
  }

  function normalizeSpecial(raw) {
    const node = raw && typeof raw === "object" ? raw : {};
    const kind = node.kind === "general" ? "general" : "author";
    const d = node.data && typeof node.data === "object" ? node.data : {};
    if (kind === "author") {
      return {
        id: typeof node.id === "string" && node.id ? node.id : U.uid("spc"),
        type: "special",
        kind: "author",
        title: L("Автор"),
        data: {
          name: String(d.name == null ? "" : d.name),
          email: String(d.email == null ? "" : d.email),
          phone: String(d.phone == null ? "" : d.phone),
          consent: Boolean(d.consent)
        }
      };
    }
    const lat = d.lat == null || d.lat === "" ? null : Number(d.lat);
    const lon = d.lon == null || d.lon === "" ? null : Number(d.lon);
    return {
      id: typeof node.id === "string" && node.id ? node.id : U.uid("spc"),
      type: "special",
      kind: "general",
      title: L("Общие данные"),
      data: {
        title: String(d.title == null ? "" : d.title),
        excerpt: String(d.excerpt == null ? "" : d.excerpt),
        body: String(d.body == null ? "" : d.body),
        cat: String(d.cat == null ? "" : d.cat),
        level: Number.isFinite(Number(d.level)) ? Math.min(4, Math.max(1, Number(d.level))) : 2,
        eventDate: String(d.eventDate == null ? "" : d.eventDate),
        place: String(d.place == null ? "" : d.place),
        lat: Number.isFinite(lat) ? lat : null,
        lon: Number.isFinite(lon) ? lon : null,
        consequences: String(d.consequences == null ? "" : d.consequences),
        source: String(d.source == null ? "" : d.source)
      },
      translations: node.translations && typeof node.translations === "object"
        ? Object.assign({}, node.translations) : {}
    };
  }

  function normalizeBio(raw) {
    const d = raw && typeof raw === "object" ? raw : {};
    const bio = {};
    for (const key of BIO_TEXT_KEYS) {
      const legacy = BIO_LEGACY_KEYS[key];
      const value = d[key] == null && legacy ? d[legacy] : d[key];
      bio[key] = String(value == null ? "" : value);
    }
    bio.birthDate = normalizeBioDate(bio.birthDate);
    bio.deathDate = normalizeBioDate(bio.deathDate);
    bio.height = normalizeBioHeight(bio.height);
    bio.portraitFileId = String(d.portraitFileId == null ? "" : d.portraitFileId);
    bio.category = BIO_CATEGORIES.includes(String(d.category || "")) ? String(d.category) : "";
    bio.idCode = normalizeParticipantId(d.idCode);
    bio.role = capitalizeParticipantText(bio.role);
    bio.status = capitalizeParticipantText(bio.status);
    return bio;
  }

  function normalizeCard(raw) {
    const d = raw && typeof raw === "object" ? raw : {};
    const card = {};
    for (const key of CARD_TEXT_KEYS) card[key] = String(d[key] == null ? "" : d[key]);
    card.role = capitalizeParticipantText(card.role);
    card.status = capitalizeParticipantText(card.status);
    card.position = capitalizeParticipantText(card.position);
    card.idCode = normalizeParticipantId(d.idCode);
    card.category = BIO_CATEGORIES.includes(String(d.category || "")) ? String(d.category) : "";
    card.birthDate = normalizeParticipantDate(d.birthDate);
    card.birthYear = card.birthDate ? card.birthDate.slice(0, 4) : normalizeParticipantYear(d.birthYear);
    if (!card.birthYear && !card.birthDate) {
      const legacyBirth = normalizeBioDate(d.birthDate);
      if (/^\d{4}$/.test(legacyBirth)) card.birthYear = normalizeParticipantYear(legacyBirth);
    }
    card.firstInterrogationDate = normalizeParticipantDate(d.firstInterrogationDate);
    return card;
  }

  function normalizeFormForSheet(sheet, rawForm, usedBlockIds) {
    const templateId = String(rawForm.templateId == null ? "" : rawForm.templateId);
    const version = Math.max(1, Number(rawForm.templateVersion) || 1);
    const template = resolveFormTemplate(templateId, version);
    const rawFields = rawForm.fields && typeof rawForm.fields === "object" && !Array.isArray(rawForm.fields)
      ? rawForm.fields
      : {};
    const fields = {};
    if (!template || !Array.isArray(template.fields)) {
      // Точной версии нет: сырые поля и blockId сохраняем без подмены последней версией.
      for (const fieldId of Object.keys(rawFields)) {
        fields[fieldId] = rawFields[fieldId];
        if (typeof rawFields[fieldId] === "string" && rawFields[fieldId]) usedBlockIds.add(rawFields[fieldId]);
      }
      return { templateId, templateVersion: version, fields };
    }
    const templateFieldIds = template.fields.map((field) => String(field.id));
    const fieldIds = [];
    for (const fieldId of templateFieldIds) {
      if (!fieldIds.includes(fieldId)) fieldIds.push(fieldId);
    }
    for (const fieldId of Object.keys(rawFields)) {
      if (!fieldIds.includes(fieldId)) fieldIds.push(fieldId);
    }
    for (const fieldId of fieldIds) {
      const inTemplate = templateFieldIds.includes(fieldId);
      const rawBlockId = typeof rawFields[fieldId] === "string" ? rawFields[fieldId] : "";
      let block = rawBlockId
        ? sheet.blocks.find((item) => item && item.type === "text" && item.id === rawBlockId) || null
        : null;
      if (block && usedBlockIds.has(block.id)) {
        block = cloneTextBlockWithTranslations(sheet, block);
      } else if (!block && inTemplate) {
        // Недостающее поле шаблона получает пустой блок.
        block = createTextBlock("");
        sheet.blocks.push(block);
      }
      if (!block) {
        // Неизвестное сырое поле без блока сохраняем как есть.
        const rawValue = hasOwn(rawFields, fieldId) ? rawFields[fieldId] : rawBlockId;
        fields[fieldId] = rawValue === undefined ? rawBlockId : rawValue;
        if (typeof rawValue === "string" && rawValue) usedBlockIds.add(rawValue);
        continue;
      }
      usedBlockIds.add(block.id);
      fields[fieldId] = block.id;
    }
    return { templateId, templateVersion: version, fields };
  }

  function normalizeStoredPages(sheet, sourcePages, kind) {
    const pages = [];
    const usedPageIds = new Set();
    const usedBlockIds = new Set();
    const validScanStatus = (value, scanFileId) =>
      (["present", "pending", "missing", "none"].includes(value) ? value : (scanFileId ? "present" : "none"));
    const validTextStatus = (value) =>
      (["transcribed", "pending", "none", "illegible"].includes(value) ? value : "");
    const pageFields = (x, pageId) => ({
      id: pageId,
      label: String(x.label == null ? "" : x.label),
      side: x.side === "recto" || x.side === "verso" ? x.side : "",
      sourceAnchor: String(x.sourceAnchor == null ? "" : x.sourceAnchor)
    });
    for (const rawPage of (Array.isArray(sourcePages) ? sourcePages : [])) {
      const x = rawPage && typeof rawPage === "object" ? rawPage : {};
      let pageId = typeof x.id === "string" && x.id ? x.id : U.uid("pg");
      if (usedPageIds.has(pageId)) pageId = U.uid("pg");
      usedPageIds.add(pageId);
      if (x.missing === true) {
        if (kind === "document") {
          pages.push({
            ...pageFields(x, pageId),
            scanFileId: "",
            scanWidth: Math.max(0, Number(x.scanWidth) || 0),
            scanHeight: Math.max(0, Number(x.scanHeight) || 0),
            scanStatus: "none",
            textStatus: "none",
            sourceTextHash: "",
            missing: true,
            missingLabel: String(x.missingLabel == null ? "" : x.missingLabel)
          });
        } else {
          pages.push({
            id: pageId,
            scanFileId: "",
            scanWidth: Math.max(0, Number(x.scanWidth) || 0),
            scanHeight: Math.max(0, Number(x.scanHeight) || 0),
            missing: true,
            missingLabel: String(x.missingLabel == null ? "" : x.missingLabel)
          });
        }
        continue;
      }
      if (x.form && typeof x.form === "object" && typeof x.form.templateId === "string" && x.form.templateId) {
        const form = normalizeFormForSheet(sheet, x.form, usedBlockIds);
        if (kind === "document") {
          pages.push({
            ...pageFields(x, pageId),
            scanFileId: String(x.scanFileId == null ? "" : x.scanFileId),
            scanWidth: Math.max(0, Number(x.scanWidth) || 0),
            scanHeight: Math.max(0, Number(x.scanHeight) || 0),
            scanStatus: validScanStatus(x.scanStatus, String(x.scanFileId || "")),
            form,
            textStatus: validTextStatus(x.textStatus) || "none",
            sourceTextHash: String(x.sourceTextHash == null ? "" : x.sourceTextHash)
          });
        } else {
          pages.push({
            id: pageId,
            scanFileId: String(x.scanFileId == null ? "" : x.scanFileId),
            scanWidth: Math.max(0, Number(x.scanWidth) || 0),
            scanHeight: Math.max(0, Number(x.scanHeight) || 0),
            form
          });
        }
        continue;
      }
      let blockId = typeof x.blockId === "string" ? x.blockId : "";
      let block = blockId
        ? sheet.blocks.find((item) => item && item.type === "text" && item.id === blockId) || null
        : null;
      if (block && usedBlockIds.has(block.id)) {
        block = cloneTextBlockWithTranslations(sheet, block);
      } else if (!block) {
        if (kind === "protocol" || blockId) {
          block = createTextBlock("");
          sheet.blocks.push(block);
        } else {
          blockId = "";
        }
      }
      if (block) usedBlockIds.add(block.id);
      if (kind === "document") {
        pages.push({
          ...pageFields(x, pageId),
          scanFileId: String(x.scanFileId == null ? "" : x.scanFileId),
          scanWidth: Math.max(0, Number(x.scanWidth) || 0),
          scanHeight: Math.max(0, Number(x.scanHeight) || 0),
          scanStatus: validScanStatus(x.scanStatus, String(x.scanFileId || "")),
          ...(block ? { blockId: block.id } : {}),
          textStatus: validTextStatus(x.textStatus) || (block && String(block.text || "").trim() ? "transcribed" : "none"),
          sourceTextHash: String(x.sourceTextHash == null ? "" : x.sourceTextHash)
        });
      } else {
        pages.push({
          id: pageId,
          scanFileId: String(x.scanFileId == null ? "" : x.scanFileId),
          blockId: block ? block.id : "",
          scanWidth: Math.max(0, Number(x.scanWidth) || 0),
          scanHeight: Math.max(0, Number(x.scanHeight) || 0)
        });
      }
    }
    return pages;
  }

  function normalizeSheet(raw) {
    const sheet = raw && typeof raw === "object" ? raw : {};
    const blocks = Array.isArray(sheet.blocks) ? sheet.blocks : [];
    const links = Array.isArray(sheet.links) ? sheet.links : [];
    const result = {
      id: typeof sheet.id === "string" && sheet.id ? sheet.id : U.uid("sht"),
      type: "sheet",
      title: String(sheet.title == null ? "" : sheet.title),
      blocks: blocks.map((b) => {
        const x = b && typeof b === "object" ? b : {};
        if (x.type === "images") {
          const items = (Array.isArray(x.items) ? x.items : [])
            .filter((item) => item && typeof item === "object" && item.fileId)
            .slice(0, 2)
            .map((item) => ({
              fileId: String(item.fileId),
              caption: String(item.caption == null ? "" : item.caption)
            }));
          return {
            id: typeof x.id === "string" && x.id ? x.id : U.uid("blk"),
            type: "images",
            layout: x.layout === "pair" && items.length === 2 ? "pair" : "single",
            items
          };
        }
        return {
          id: typeof x.id === "string" && x.id ? x.id : U.uid("blk"),
          type: "text",
          text: String(x.text == null ? "" : x.text)
        };
      }),
      links: links.map((l) => {
        const x = l && typeof l === "object" ? l : {};
        return {
          id: typeof x.id === "string" && x.id ? x.id : U.uid("lnk"),
          title: String(x.title == null ? "" : x.title),
          url: String(x.url == null ? "" : x.url)
        };
      }),
      translations: normalizeTranslations(sheet.translations)
    };
    if (sheet.kind === "biography") {
      result.kind = "biography";
      result.bio = normalizeBio(sheet.bio);
    }
    if (sheet.kind === "card") {
      result.kind = "card";
      result.card = normalizeCard(sheet.card);
    }
    if (sheet.kind === "protocol") {
      result.kind = "protocol";
      const sourcePages = sheet.protocol && Array.isArray(sheet.protocol.pages) ? sheet.protocol.pages : [];
      const pages = normalizeStoredPages(result, sourcePages, "protocol");
      if (!pages.length) {
        let textBlock = result.blocks.find((block) => block.type === "text");
        if (!textBlock) {
          textBlock = createTextBlock("");
          result.blocks.push(textBlock);
        }
        pages.push({
          id: U.uid("pg"),
          scanFileId: "",
          blockId: textBlock.id,
          scanWidth: 0,
          scanHeight: 0
        });
      }
      result.protocol = { pages };
    }
    if (sheet.kind === "document") {
      result.kind = "document";
      result.document = normalizeDocumentMeta(sheet.document);
      result.pages = normalizeStoredPages(result, sheet.pages, "document");
    }
    return result;
  }

  function normalizeTranslations(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const [lang, value] of Object.entries(raw)) {
      if (!LANGS.some((item) => item.code === lang) || !value || typeof value !== "object") continue;
      const item = {
        title: String(value.title == null ? "" : value.title),
        blocks: {},
        captions: {},
        bio: {},
        card: {},
        links: {},
        engine: String(value.engine || ""),
        updatedAt: String(value.updatedAt || "")
      };
      if (value.blocks && typeof value.blocks === "object") {
        for (const [id, text] of Object.entries(value.blocks)) item.blocks[id] = String(text == null ? "" : text);
      }
      if (value.captions && typeof value.captions === "object") {
        for (const [id, text] of Object.entries(value.captions)) item.captions[id] = String(text == null ? "" : text);
      }
      if (value.bio && typeof value.bio === "object") {
        for (const [key, text] of Object.entries(value.bio)) item.bio[key] = String(text == null ? "" : text);
        for (const [current, legacy] of Object.entries(BIO_LEGACY_KEYS)) {
          if (item.bio[legacy] && !item.bio[current]) item.bio[current] = item.bio[legacy];
          delete item.bio[legacy];
        }
      }
      if (value.card && typeof value.card === "object") {
        for (const [key, text] of Object.entries(value.card)) item.card[key] = String(text == null ? "" : text);
      }
      if (value.links && typeof value.links === "object") {
        for (const [id, link] of Object.entries(value.links)) {
          item.links[id] = { title: String(link && link.title || ""), url: String(link && link.url || "") };
        }
      }
      out[lang] = item;
    }
    return out;
  }

  function normalizeNode(raw) {
    const node = raw && typeof raw === "object" ? raw : {};
    if (node.type === "special") return normalizeSpecial(node);
    if (node.type === "section") {
      const profile = node.kind === "storage"
        ? (STORAGE_KINDS[node.storageKind] || STORAGE_KINDS.participants)
        : (STORAGE_KINDS[node.kind] || null);
      const kind = profile ? "storage" : "book";
      const children = Array.isArray(node.children) ? node.children : [];
      const files = Array.isArray(node.files) ? node.files : [];
      return {
        id: typeof node.id === "string" && node.id ? node.id : U.uid("sec"),
        type: "section",
        kind,
        ...(profile ? { storageKind: profile.id } : {}),
        title: profile ? profile.label : String(node.title == null ? "" : node.title),
        children: kind === "book" || (profile && profile.canSheets)
          ? children.filter((c) => c && c.type === "sheet").map(normalizeSheet)
          : [],
        files: files.map(normalizeFile)
      };
    }
    return normalizeSheet(node);
  }

  function normalizeProject(raw) {
    const p = raw && typeof raw === "object" ? raw : {};
    const fallbackTitle = p.template === "case" ? L("Новое дело") : L("Новый проект");
    const normalized = {
      id: typeof p.id === "string" && p.id ? p.id : U.uid("prj"),
      title: String(p.title || fallbackTitle).trim() || fallbackTitle,
      template: TEMPLATE_IDS.includes(p.template) ? p.template : "blank",
      originLang: hasLang(p.originLang) ? p.originLang : "en",
      minEditorVersion: normalizeEditorVersion(p.minEditorVersion),
      nodes: orderSpecials((Array.isArray(p.nodes) ? p.nodes : []).map(normalizeNode)),
      log: (Array.isArray(p.log) ? p.log : [])
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => ({
          at: entry.at || null,
          who: String(entry.who == null ? "" : entry.who),
          action: String(entry.action == null ? "" : entry.action),
          detail: String(entry.detail == null ? "" : entry.detail)
        })),
      rev: Number.isFinite(Number(p.rev)) ? Number(p.rev) : 0,
      createdAt: p.createdAt || null,
      updatedAt: p.updatedAt || null
    };
    if (p.participantSeq != null && Number.isInteger(Number(p.participantSeq))) {
      normalized.participantSeq = Math.max(0, Math.min(9999, Math.trunc(Number(p.participantSeq))));
    }
    return normalized;
  }

  NS.model = {
    LANGS,
    TEMPLATE_IDS,
    EDITOR_VERSION,
    BASELINE_EDITOR_VERSION,
    normalizeEditorVersion,
    compareEditorVersions,
    isProjectVersionLocked,
    stampProjectVersion,
    findStorageSection,
    SECTION_KINDS,
    SECTION_KIND_LIST,
    STORAGE_KINDS,
    STORAGE_KIND_LIST,
    CATEGORIES,
    LEVELS,
    sectionKind,
    storageKind,
    sectionConfig,
    isFileAllowed,
    langLabel,
    hasLang,
    createTextBlock,
    createImageBlock,
    createLink,
    createSheet,
    createBiographySheet,
    createCardSheet,
    createProtocolSheet,
    createProtocolPage,
    createMissingProtocolPage,
    createProtocolFormPage,
    setProtocolPageForm,
    setPageForm,
    addProtocolSheet,
    createDocumentSheet,
    createDocumentPage,
    replaceDocumentPages,
    addDocumentSheet,
    countDocumentSheets,
    normalizeDocumentMeta,
    sheetOriginLang,
    protocolPages,
    documentPages,
    sheetPages,
    pageMissing,
    pageTextBlock,
    pageForm,
    pageFieldBlock,
    pageFieldBlocks,
    pageBlockIds,
    removePageBlocks,
    protocolPageMissing,
    protocolPageTextBlock,
    protocolPageForm,
    protocolPageFieldBlock,
    protocolPageFieldBlocks,
    removeProtocolPage,
    countProtocolSheets,
    createSection,
    createProject,
    countSheets,
    addSection,
    addStorageSection,
    addSheet,
    addBiographySheet,
    addCardSheet,
    findNode,
    removeNode,
    findFile,
    removeFile,
    findPhotoFiles,
    findScanFiles,
    ensurePhotoSection,
    ensureScanSection,
    ensureSection,
    createSpecial,
    findSpecial,
    orderSpecials,
    orderedSectionsForDisplay,
    orderedNodesForDisplay,
    addSpecial,
    normalizeFile,
    normalizeSpecial,
    normalizeBio,
    normalizeCard,
    normalizeBioDate,
    normalizeBioHeight,
    normalizeParticipantId,
    normalizeParticipantYear,
    normalizeParticipantDate,
    capitalizeParticipantText,
    ageOnDate,
    cardAge,
    biographyAgeAtDeath,
    participantSheetIdCode,
    nextParticipantId,
    dropCaptionTranslations,
    shiftCaptionTranslations,
    normalizeSheet,
    BIO_TEXT_KEYS,
    CARD_TEXT_KEYS,
    BIO_CATEGORIES,
    BIO_NONTRANSLATABLE_KEYS,
    normalizeNode,
    normalizeProject
  };
})(typeof window !== "undefined" ? window : globalThis);
