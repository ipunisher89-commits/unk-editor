(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const M = NS.model;
  const U = NS.util;
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const encoder = new global.TextEncoder();
  const decoder = new global.TextDecoder("utf-8");

  const MEDIA_KINDS = ["photo", "audio", "video", "document", "tray"];
  const SECTION_FOR_KIND = {
    photo: "photo",
    audio: "audio",
    video: "video",
    document: "documents",
    tray: "tray"
  };
  const TITLE_FOR_KIND = {
    photo: "Фотоматериалы",
    audio: "Аудиоматериалы",
    video: "Видеоматериалы",
    document: "Документы",
    tray: "Лоток"
  };
  const MIME_BY_EXT = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
    gif: "image/gif", avif: "image/avif", svg: "image/svg+xml",
    mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav",
    flac: "audio/flac", opus: "audio/opus",
    mp4: "video/mp4", webm: "video/webm",
    pdf: "application/pdf", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain", rtf: "application/rtf",
    odt: "application/vnd.oasis.opendocument.text",
    ods: "application/vnd.oasis.opendocument.spreadsheet",
    odp: "application/vnd.oasis.opendocument.presentation",
    csv: "text/csv", md: "text/markdown"
  };

  function parseJson(bytes) {
    try {
      return JSON.parse(decoder.decode(bytes));
    } catch (err) {
      return null;
    }
  }

  function textBody(value) {
    if (Array.isArray(value)) return value.map((item) => String(item == null ? "" : item)).join("\n\n");
    return String(value == null ? "" : value);
  }

  function inferMime(name, kind) {
    const ext = String(name || "").split(".").pop().toLowerCase();
    if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
    if (kind === "photo") return "image/jpeg";
    if (kind === "audio") return "audio/mpeg";
    if (kind === "video") return "video/mp4";
    return "application/octet-stream";
  }

  function mediaEntries(caseData) {
    const list = Array.isArray(caseData.media) ? caseData.media.slice() : [];
    if (!list.length && Array.isArray(caseData.photos)) {
      for (const photo of caseData.photos) {
        if (photo && photo.src) list.push({ kind: "photo", src: photo.src, caption: photo.caption || "" });
      }
    }
    return list;
  }

  function badLegacy() {
    const err = new Error(L("Старый .unk не похож на дело UNK."));
    err.code = "badLegacy";
    return err;
  }

  function fromEntries(entries) {
    const rootBytes = entries.get("case.json");
    if (!rootBytes) throw badLegacy();
    const caseData = parseJson(rootBytes);
    if (!caseData || typeof caseData !== "object" || Array.isArray(caseData)) throw badLegacy();
    const markers = ["version", "no", "sections", "media", "photos", "texts", "author", "originLang", "cat", "eventDate"];
    if (!markers.some((key) => Object.prototype.hasOwnProperty.call(caseData, key))) throw badLegacy();

    const texts = {};
    for (const [name, bytes] of entries) {
      const match = /^texts\/([^/]+)\.json$/.exec(name);
      if (!match) continue;
      const parsed = parseJson(bytes);
      if (parsed && typeof parsed === "object") texts[match[1]] = parsed;
    }
    if (caseData.texts && typeof caseData.texts === "object") {
      for (const [lang, value] of Object.entries(caseData.texts)) {
        if (!texts[lang] && value && typeof value === "object") texts[lang] = value;
      }
    }

    const originLang = M.hasLang(caseData.originLang)
      ? caseData.originLang
      : (Object.keys(texts)[0] || "ru");
    const origin = texts[originLang] || {};
    const title = String(origin.title || caseData.title || caseData.no || L("Дело")).trim() || L("Дело");
    const project = M.createProject({ template: "case", originLang, title });

    const authorNode = M.addSpecial(project, "author");
    const sourceAuthor = caseData.author && typeof caseData.author === "object" ? caseData.author : {};
    if (authorNode) {
      authorNode.data = {
        name: String(sourceAuthor.name == null ? "" : sourceAuthor.name),
        email: String(sourceAuthor.email == null ? "" : sourceAuthor.email),
        phone: String(sourceAuthor.phone == null ? "" : sourceAuthor.phone),
        consent: Boolean(sourceAuthor.consent)
      };
    }

    const generalNode = M.addSpecial(project, "general");
    if (generalNode) {
      const lat = caseData.lat == null || caseData.lat === "" ? null : Number(caseData.lat);
      const lon = caseData.lon == null || caseData.lon === "" ? null : Number(caseData.lon);
      const level = Number(caseData.level);
      generalNode.data = {
        title: String(origin.title || caseData.title || ""),
        excerpt: String(origin.excerpt || ""),
        body: textBody(origin.body),
        cat: String(caseData.cat || ""),
        level: Number.isFinite(level) ? Math.min(4, Math.max(1, level)) : 2,
        eventDate: String(caseData.eventDate || ""),
        place: String(caseData.place || ""),
        lat: Number.isFinite(lat) ? lat : null,
        lon: Number.isFinite(lon) ? lon : null,
        consequences: String(caseData.consequences || ""),
        source: String(caseData.source || "")
      };
    }

    for (const section of (Array.isArray(caseData.sections) ? caseData.sections : [])) {
      const book = M.addSection(project, "book", String(section && section.title || L("Книга")));
      for (const sourceSheet of (section && Array.isArray(section.sheets) ? section.sheets : [])) {
        const sheet = M.createSheet(String(sourceSheet && sourceSheet.title || L("Лист")));
        sheet.blocks = [];
        const meta = [];
        if (sourceSheet && sourceSheet.date) meta.push(L("Дата:") + " " + sourceSheet.date);
        if (sourceSheet && sourceSheet.place) meta.push(L("Место:") + " " + sourceSheet.place);
        if (meta.length) sheet.blocks.push(M.createTextBlock("> " + meta.join("\n> ")));
        if (sourceSheet && sourceSheet.text) sheet.blocks.push(M.createTextBlock(String(sourceSheet.text)));
        if (!sheet.blocks.length) sheet.blocks.push(M.createTextBlock(""));
        book.children.push(sheet);
      }
    }

    const files = [];
    const sectionByKind = new Map();
    let skipped = 0;
    for (const item of mediaEntries(caseData)) {
      if (!item || typeof item !== "object") {
        skipped += 1;
        continue;
      }
      const kind = MEDIA_KINDS.includes(item.kind) ? item.kind : "tray";
      const source = String(item.src || "").replace(/^\/+/, "");
      if (!source) {
        skipped += 1;
        continue;
      }
      let bytes = entries.get(source);
      if (!bytes) {
        const base = source.split("/").pop();
        bytes = entries.get("media/" + base) || entries.get(base);
      }
      if (!bytes) {
        skipped += 1;
        continue;
      }

      const fileName = source.split("/").pop() || ("file-" + (files.length + 1));
      const name = item.caption ? String(item.caption) : fileName;
      const mime = item.mime ? String(item.mime) : inferMime(fileName, kind);
      const id = U.uid("file");
      const fileRecord = {
        id,
        name,
        mime,
        size: bytes.length,
        displayId: null,
        variants: [],
        width: 0,
        height: 0
      };

      let section = sectionByKind.get(kind);
      if (!section) {
        section = M.addStorageSection(project, SECTION_FOR_KIND[kind]);
        sectionByKind.set(kind, section);
      }
      section.files.push(fileRecord);
      files.push({ id, name, mime, size: bytes.length, data: bytes });
    }

    return { project, files, skipped };
  }

  function safeMediaName(name, used) {
    const base = String(name || "file")
      .replace(/[\\/]/g, "_")
      .replace(/[^\w.\-]/g, "_")
      .slice(0, 80) || "file";
    const match = /^(.*?)(\.[^.]+)?$/.exec(base);
    const stem = match[1] || "file";
    const ext = match[2] || "";
    let candidate = base;
    let n = 2;
    while (used.has(candidate.toLowerCase())) {
      candidate = stem + "-" + n + ext;
      n += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  }

  function sheetPages(sheet) {
    if (!sheet) return [];
    if (typeof M.sheetPages === "function") return M.sheetPages(sheet) || [];
    // Запасной путь до интеграции модели с document-листами.
    if (Array.isArray(sheet.pages)) return sheet.pages;
    return sheet.protocol && Array.isArray(sheet.protocol.pages) ? sheet.protocol.pages : [];
  }

  function pageTextBlock(sheet, page) {
    if (typeof M.pageTextBlock === "function") return M.pageTextBlock(sheet, page);
    return (sheet.blocks || []).find((block) =>
      block && block.type === "text" && block.id === page.blockId) || null;
  }

  function pageFieldBlocks(sheet, page) {
    if (typeof M.pageFieldBlocks === "function") return M.pageFieldBlocks(sheet, page) || [];
    if (typeof M.protocolPageFieldBlocks === "function") return M.protocolPageFieldBlocks(sheet, page) || [];
    const fields = page && page.form && page.form.fields ? page.form.fields : null;
    if (!fields) return [];
    const out = [];
    for (const fieldId of Object.keys(fields)) {
      const block = (sheet.blocks || []).find((item) =>
        item && item.type === "text" && item.id === fields[fieldId]);
      if (block) out.push({ fieldId, block });
    }
    return out;
  }

  function pageText(sheet, page) {
    if (!page) return "";
    const missing = typeof M.pageMissing === "function" ? M.pageMissing(page) : page.missing === true;
    if (missing) return "";
    const parts = [];
    const block = pageTextBlock(sheet, page);
    if (block && String(block.text == null ? "" : block.text).trim()) parts.push(String(block.text));
    for (const item of pageFieldBlocks(sheet, page)) {
      const text = item && item.block ? String(item.block.text == null ? "" : item.block.text) : "";
      if (text.trim()) parts.push(text);
    }
    return parts.join("\n\n").trim();
  }

  function sheetPagesText(sheet) {
    return sheetPages(sheet).map((page) => pageText(sheet, page)).filter(Boolean).join("\n\n").trim();
  }

  function blockText(sheet) {
    return (sheet.blocks || [])
      .filter((block) => block.type !== "images")
      .map((block) => String(block.text == null ? "" : block.text))
      .join("\n\n")
      .trim();
  }

  const BIO_FIELD_KEYS = [
    "idCode", "role", "birthDate", "deathDate", "birthPlace", "height", "status",
    "summary", "earlyYears", "involvement", "laterLife", "uncertain", "portraitCaption"
  ];
  const BIO_FIELD_LABELS = {
    idCode: "ID",
    role: "Роль",
    birthDate: "Дата рождения",
    deathDate: "Дата смерти",
    birthPlace: "Место рождения",
    height: "Рост",
    status: "Статус",
    summary: "Коротко",
    earlyYears: "Ранние годы",
    involvement: "Участие в событии",
    laterLife: "Судьба",
    uncertain: "Неизвестное и спорное",
    portraitCaption: "Подпись к портрету"
  };
  const CARD_FIELD_KEYS = [
    "idCode", "status", "position", "role", "birthYear", "birthDate", "firstInterrogationDate"
  ];
  const CARD_FIELD_LABELS = {
    idCode: "ID",
    status: "Статус",
    position: "Должность",
    role: "Роль",
    birthYear: "Год рождения",
    birthDate: "Дата рождения",
    firstInterrogationDate: "Дата первого допроса"
  };

  function labeledText(source, keys, labels) {
    const lines = [];
    for (const key of keys) {
      const value = source && source[key];
      if (value == null || !String(value).trim()) continue;
      lines.push(L(labels[key] || key) + ": " + String(value).trim());
    }
    return lines.join("\n");
  }

  function sheetText(sheet) {
    if (!sheet) return "";
    if (sheet.kind === "document") return sheetPagesText(sheet);
    // Для протокола сохраняем прежний порядок блоков, чтобы не менять текущий экспорт.
    if (sheet.kind === "protocol") return blockText(sheet);
    if (sheet.kind === "biography") {
      return [labeledText(sheet.bio || {}, BIO_FIELD_KEYS, BIO_FIELD_LABELS), blockText(sheet)]
        .filter(Boolean).join("\n\n");
    }
    if (sheet.kind === "card") {
      return [labeledText(sheet.card || {}, CARD_FIELD_KEYS, CARD_FIELD_LABELS), blockText(sheet)]
        .filter(Boolean).join("\n\n");
    }
    return blockText(sheet);
  }

  function bodyParagraphs(body) {
    return String(body == null ? "" : body)
      .split(/\n\s*\n/)
      .map((part) => part.trim())
      .filter(Boolean);
  }

  function toEntries(project, files) {
    const dataById = new Map((files || []).map((file) => [file.id, file.data]));
    const generalNode = M.findSpecial(project, "general");
    const authorNode = M.findSpecial(project, "author");
    const general = generalNode && generalNode.data ? generalNode.data : {};
    const author = authorNode && authorNode.data ? authorNode.data : {};
    const lang = M.hasLang(project.originLang) ? project.originLang : "ru";
    const sections = [];
    const topSheets = [];

    for (const node of (project.nodes || [])) {
      if (node.type === "sheet") {
        topSheets.push(node);
        continue;
      }
      if (node.type !== "section") continue;
      const childSheets = (node.children || []).filter((child) => child.type === "sheet");
      const isBook = node.kind === "book";
      const config = M.sectionConfig(node);
      if (!isBook && !(config && config.canSheets && childSheets.length)) continue;
      const sheets = childSheets.map((sheet, index) => ({
        no: index + 1,
        title: sheet.title || (L("Лист") + " " + (index + 1)),
        text: sheetText(sheet),
        date: "",
        place: ""
      }));
      sections.push({
        title: node.title || (isBook ? L("Книга") : (config && config.label) || L("Книга")),
        sheets
      });
    }
    if (topSheets.length) {
      sections.push({
        title: L("Листы"),
        sheets: topSheets.map((sheet, index) => ({
          no: index + 1,
          title: sheet.title || (L("Лист") + " " + (index + 1)),
          text: sheetText(sheet),
          date: "",
          place: ""
        }))
      });
    }

    const entries = [];
    const usedNames = new Set();
    const media = [];
    const kindOrder = ["photo", "audio", "video", "document", "tray"];
    const codePrefix = { photo: "Ф", audio: "А", video: "В", document: "Д", tray: "" };
    const kindForSection = { photo: "photo", audio: "audio", video: "video", documents: "document", tray: "tray" };

    for (const kind of kindOrder) {
      let counter = 0;
      for (const node of (project.nodes || [])) {
        if (node.type !== "section") continue;
        const profile = M.sectionConfig(node).id;
        if (kind === "document"
          ? (profile !== "documents" && profile !== "book")
          : profile !== kindForSection[kind]) continue;
        for (const file of (node.files || [])) {
          const data = dataById.get(file.id);
          if (!data) {
            const err = new Error(L("Не хватает файла для экспорта:") + " " + (file.name || file.id));
            err.code = "missingFile";
            throw err;
          }
          counter += 1;
          const name = safeMediaName(file.name || ("file-" + file.id), usedNames);
          const src = "media/" + name;
          entries.push({ name: src, data });
          media.push({
            kind,
            no: kind === "tray" ? "" : (codePrefix[kind] + "-" + String(counter).padStart(2, "0")),
            src,
            url: "",
            caption: file.name || name,
            place: "",
            date: "",
            cover: false
          });
        }
      }
    }

    const caseData = {
      version: "1.0",
      no: "",
      cat: String(general.cat || "other"),
      level: Number.isFinite(Number(general.level)) ? Number(general.level) : 2,
      eventDate: String(general.eventDate || ""),
      place: String(general.place || ""),
      lat: general.lat == null ? null : general.lat,
      lon: general.lon == null ? null : general.lon,
      originLang: lang,
      consequences: String(general.consequences || ""),
      source: String(general.source || ""),
      author: {
        name: String(author.name || ""),
        email: String(author.email || ""),
        phone: String(author.phone || ""),
        consent: Boolean(author.consent)
      },
      languages: [lang],
      sections,
      media,
      updatedAt: project.updatedAt || null
    };
    const texts = {
      title: String(general.title || project.title || ""),
      excerpt: String(general.excerpt || ""),
      body: bodyParagraphs(general.body)
    };

    entries.push({ name: "case.json", data: encoder.encode(JSON.stringify(caseData, null, 2)) });
    entries.push({ name: "texts/" + lang + ".json", data: encoder.encode(JSON.stringify(texts, null, 2)) });
    return entries;
  }

  NS.legacy = { fromEntries, toEntries };
})(typeof window !== "undefined" ? window : globalThis);
