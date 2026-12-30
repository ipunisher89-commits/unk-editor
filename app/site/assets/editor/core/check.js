(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const L = NS.i18n ? NS.i18n.t : function (text) { return text; };
  const M = NS.model;
  const F = NS.forms;

  function issue(code, message) {
    return { code, message };
  }

  function trimmed(value) {
    return String(value == null ? "" : value).trim();
  }

  function exactFormTemplate(templateId, templateVersion) {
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
    if (Math.max(1, Number(template.version) || 1) !== version) return null;
    return template;
  }

  function sheetHasContent(sheet) {
    if (sheet.kind === "biography") {
      return M.BIO_TEXT_KEYS.some((key) => key !== "portraitCaption" && trimmed((sheet.bio || {})[key]).length > 0);
    }
    if (sheet.kind === "card") {
      return trimmed((sheet.card || {}).idCode).length > 0 ||
        M.CARD_TEXT_KEYS.some((key) => trimmed((sheet.card || {})[key]).length > 0);
    }
    if (sheet.kind === "protocol" || sheet.kind === "document") {
      const pages = M.sheetPages(sheet);
      if (pages.some((page) => page && (
        trimmed(page.scanFileId).length > 0 ||
        (M.pageTextBlock(sheet, page) && trimmed(M.pageTextBlock(sheet, page).text).length > 0) ||
        M.pageFieldBlocks(sheet, page).some((item) => trimmed(item.block.text).length > 0)
      ))) return true;
    }
    const blocks = sheet.blocks || [];
    if (blocks.some((block) => {
      if (block.type === "images") return (block.items || []).length > 0;
      return trimmed(block.text).length > 0;
    })) return true;
    return (sheet.links || []).length > 0;
  }

  function missingGeneralFields(general, translation) {
    const data = general.data || {};
    const fields = [
      ["title", "Заголовок"],
      ["excerpt", "Анонс"],
      ["body", "Текст «Общих данных»"],
      ["consequences", "Последствия"],
      ["source", "Источник"],
      ["place", "Место"]
    ];
    const missing = [];
    for (const [key, label] of fields) {
      if (trimmed(data[key]) && !trimmed((translation || {})[key])) missing.push(label);
    }
    return missing;
  }

  function missingSheetFields(sheet, translation) {
    const tr = translation || {};
    const missing = [];
    const protocolFieldLabels = new Map();
    if (sheet.kind === "protocol" || sheet.kind === "document") {
      M.sheetPages(sheet).forEach((page, pageIndex) => {
        if (!M.pageForm(page)) return;
        const template = exactFormTemplate(page.form.templateId, page.form.templateVersion);
        for (const fieldId of Object.keys(page.form.fields || {})) {
          const blockId = page.form.fields[fieldId];
          const label = template && typeof F.fieldLabelFor === "function"
            ? F.fieldLabelFor(template, fieldId, template.originLang || "ru")
            : fieldId;
          protocolFieldLabels.set(blockId, L("Страница") + " " + (pageIndex + 1) + " · " + label);
        }
      });
    }
    if (trimmed(sheet.title) && !trimmed(tr.title)) missing.push("Заголовок листа");
    if (sheet.kind === "biography") {
      const labels = {
        role: "Роль", birthDate: "Дата рождения", deathDate: "Дата смерти", birthPlace: "Место рождения",
        height: "Рост", status: "Статус", summary: "Коротко", earlyYears: "Ранние годы",
        involvement: "Участие в событии", laterLife: "Судьба", uncertain: "Неизвестное и спорное",
        portraitCaption: "Подпись к портрету"
      };
      for (const key of M.BIO_TEXT_KEYS) {
        if (M.BIO_NONTRANSLATABLE_KEYS.includes(key)) continue;
        if (trimmed((sheet.bio || {})[key]) && !trimmed((tr.bio || {})[key])) missing.push(labels[key] || key);
      }
    }
    if (sheet.kind === "card") {
      const labels = { status: "Статус в деле", position: "Должность", role: "Роль" };
      for (const key of M.CARD_TEXT_KEYS) {
        if (trimmed((sheet.card || {})[key]) && !trimmed((tr.card || {})[key])) missing.push(labels[key] || key);
      }
    }
    for (const block of (sheet.blocks || [])) {
      if (block.type === "text") {
        if (trimmed(block.text) && !trimmed((tr.blocks || {})[block.id])) {
          missing.push(protocolFieldLabels.get(block.id) || "Текст");
        }
      } else if (block.type === "images") {
        (block.items || []).forEach((item, index) => {
          if (trimmed(item.caption) && !trimmed((tr.captions || {})[block.id + ":" + index])) missing.push("Подпись к фото");
        });
      }
    }
    for (const link of (sheet.links || [])) {
      if (trimmed(link.title) && !trimmed(((tr.links || {})[link.id] || {}).title)) missing.push("Название ссылки");
    }
    return missing;
  }

  function formIssues(sheet, page, warnings) {
    const form = M.pageForm(page);
    if (!form) return;
    const formId = String(form.templateId || "");
    const version = Math.max(1, Number(form.templateVersion) || 1);
    const latest = formId && F && typeof F.get === "function" ? F.get(formId) : null;
    const exact = exactFormTemplate(formId, version);
    let template = null;
    if (!latest) {
      warnings.push(issue("formUnknownTemplate", L("Неизвестный бланк: ") + (formId || L("без идентификатора")) + "."));
    } else if (!exact) {
      warnings.push(issue("formVersionUnsupported", L("Неподдерживаемая версия бланка: ") + formId + " v" + version + "."));
    } else {
      template = exact;
    }
    const fields = form.fields && typeof form.fields === "object" ? form.fields : {};
    const blocks = sheet.blocks || [];
    const labelFor = (fieldId) => {
      if (template && F && typeof F.fieldLabelFor === "function") {
        return F.fieldLabelFor(template, fieldId, template.originLang || "ru");
      }
      return fieldId;
    };
    if (template) {
      for (const field of template.fields || []) {
        const fieldId = String(field.id);
        if (!Object.prototype.hasOwnProperty.call(fields, fieldId)) {
          warnings.push(issue("formFieldMissing", L("В бланке нет поля: ") + labelFor(fieldId) + "."));
        }
      }
    }
    for (const fieldId of Object.keys(fields)) {
      const blockId = fields[fieldId];
      const block = typeof blockId === "string" && blockId
        ? blocks.find((item) => item && item.type === "text" && item.id === blockId) || null
        : null;
      if (!block) {
        warnings.push(issue("formBlockMissing", L("У поля бланка нет текстового блока: ") + labelFor(fieldId) + "."));
      }
    }
    if (template && (template.fields || []).length) {
      const ids = [];
      for (const field of template.fields) {
        const fieldId = String(field.id);
        if (!ids.includes(fieldId)) ids.push(fieldId);
      }
      for (const fieldId of Object.keys(fields)) {
        if (!ids.includes(fieldId)) ids.push(fieldId);
      }
      const allEmpty = ids.every((fieldId) => {
        const blockId = fields[fieldId];
        const block = typeof blockId === "string" && blockId
          ? blocks.find((item) => item && item.type === "text" && item.id === blockId) || null
          : null;
        return !block || !trimmed(block.text);
      });
      if (allEmpty) warnings.push(issue("formEmpty", L("Бланк не заполнен: все поля пусты.")));
    }
  }

  function duplicateBlockIssues(sheet, warnings) {
    if (sheet.kind !== "protocol" && sheet.kind !== "document") return;
    const uses = new Map();
    const add = (blockId) => {
      if (typeof blockId !== "string" || !blockId) return;
      uses.set(blockId, (uses.get(blockId) || 0) + 1);
    };
    for (const page of M.sheetPages(sheet)) {
      if (!page) continue;
      add(page.blockId);
      const form = M.pageForm(page);
      if (form && form.fields && typeof form.fields === "object") {
        for (const blockId of Object.values(form.fields)) add(blockId);
      }
    }
    for (const [blockId, count] of uses) {
      if (count > 1) {
        warnings.push(issue("formDuplicateBlock", L("Один блок используется несколько раз: ") + blockId + "."));
      }
    }
  }

  function translationIssues(project, general, sheets, blocking) {
    const origin = M.hasLang(project.originLang) ? project.originLang : "ru";
    const allLanguages = M.LANGS.map((item) => item.code);
    const add = (nodeTitle, lang, missing) => {
      if (!missing.length) return;
      const unique = [];
      for (const label of missing) if (!unique.includes(label)) unique.push(label);
      blocking.push(issue(
        "translationMissing",
        L("Нет перевода: ") + M.langLabel(lang) + " — " + nodeTitle + ": " + unique.map((label) => L(label)).join(", ")
      ));
    };
    if (general) {
      const translations = general.translations || {};
      const languages = allLanguages.filter((code) => code !== origin);
      for (const lang of languages) add(L("Общие данные"), lang, missingGeneralFields(general, translations[lang]));
    }
    for (const sheet of sheets) {
      const translations = sheet.translations || {};
      const sheetOrigin = M.sheetOriginLang ? M.sheetOriginLang(sheet, project) : origin;
      const languages = allLanguages.filter((code) => code !== sheetOrigin);
      for (const lang of languages) add(labelOf(sheet), lang, missingSheetFields(sheet, translations[lang]));
    }
  }

  function labelOf(node) {
    return (node && node.title) || L("Без названия");
  }

  function check(project) {
    const blocking = [];
    const warnings = [];
    const general = M.findSpecial(project, "general");
    const author = M.findSpecial(project, "author");

    if (!general) {
      blocking.push(issue("noGeneral", L("Нет листа «Общие данные».")));
    } else {
      const data = general.data || {};
      if (!trimmed(data.title)) blocking.push(issue("noTitle", L("Нет заголовка.")));
      if (!trimmed(data.cat)) blocking.push(issue("noCategory", L("Не выбрана рубрика.")));
      if (!trimmed(data.eventDate)) blocking.push(issue("noDate", L("Нет даты события.")));
      if (!trimmed(data.place) && (data.lat == null || data.lon == null)) {
        blocking.push(issue("noPlace", L("Нет места и координат.")));
      }
      if (!trimmed(data.excerpt)) blocking.push(issue("noExcerpt", L("Нет анонса.")));
      if (!trimmed(data.body)) blocking.push(issue("noBody", L("Нет текста «Общих данных».")));
      if (!trimmed(data.source)) blocking.push(issue("noSource", L("Не указан источник.")));
    }

    if (!author) {
      warnings.push(issue("noAuthor", L("Нет листа «Автор».")));
    } else {
      const data = author.data || {};
      if (!trimmed(data.name) || !trimmed(data.email)) {
        warnings.push(issue("authorIncomplete", L("У автора не заполнены имя или почта.")));
      }
      if (!data.consent) warnings.push(issue("noConsent", L("Нет согласия автора.")));
    }

    const photoFiles = M.findPhotoFiles(project);
    if (!photoFiles.length) {
      warnings.push(issue("noPhotos", L("В проекте нет фотографий.")));
    } else if (photoFiles.length < 2) {
      warnings.push(issue("fewPhotos", L("Фотографий меньше двух.")));
    }

    const tray = (project.nodes || []).find((node) =>
      node.type === "section" && M.sectionConfig(node).id === "tray" && (node.files || []).length
    );
    if (tray) warnings.push(issue("tray", L("В проекте есть файлы в лотке.")));

    const sheets = [];
    for (const node of (project.nodes || [])) {
      if (node.type === "section" && node.kind === "book" && !(node.children || []).length) {
        warnings.push(issue("emptyBook", L("Пустая книга: «") + (node.title || L("Без названия")) + "»."));
      }
      if (node.type === "sheet") sheets.push(node);
      if (node.type === "section") {
        for (const child of (node.children || [])) {
          if (child.type === "sheet") sheets.push(child);
        }
      }
    }
    for (const sheet of sheets) {
      if (!sheetHasContent(sheet)) {
        warnings.push(issue("emptySheet", L("Пустой лист: «") + (sheet.title || L("Без названия")) + "»."));
      }
      if (sheet.kind === "protocol") {
        const pages = M.protocolPages(sheet);
        pages.forEach((page, index) => {
          if (M.protocolPageMissing(page)) {
            const label = String(page.missingLabel || "").trim() || (L("Страница") + " " + (index + 1));
            warnings.push(issue("protocolPageMissing", L("Лист отсутствует") + ": " + label));
            return;
          }
          if (!page || !trimmed(page.scanFileId)) {
            warnings.push(issue("protocolNoScan", L("Протокол: страница ") + (index + 1) + L(" без скана.")));
          }
          if (M.protocolPageForm(page)) return;
          const block = page ? M.protocolPageTextBlock(sheet, page) : null;
          if (!block || !trimmed(block.text)) {
            warnings.push(issue("protocolNoText", L("Протокол: страница ") + (index + 1) + L(" без текста.")));
          }
        });
      }
      if (sheet.kind === "document") {
        const pages = M.documentPages(sheet);
        pages.forEach((page, index) => {
          if (M.pageMissing(page)) {
            const label = String(page.missingLabel || "").trim() || (L("Страница") + " " + (index + 1));
            warnings.push(issue("documentPageMissing", L("Страница документа отсутствует") + ": " + label));
            return;
          }
          if (!page || !trimmed(page.scanFileId)) {
            const scanStatus = trimmed(page && page.scanStatus);
            if (scanStatus !== "pending" && scanStatus !== "none") {
              warnings.push(issue("documentNoScan", L("Документ: страница ") + (index + 1) + L(" без скана.")));
            }
          }
          if (M.pageForm(page)) return;
          const textStatus = trimmed(page && page.textStatus);
          if (textStatus === "none" || textStatus === "illegible" || textStatus === "pending") return;
          const block = page ? M.pageTextBlock(sheet, page) : null;
          if (!block || !trimmed(block.text)) {
            warnings.push(issue("documentNoText", L("Документ: страница ") + (index + 1) + L(" без текста.")));
          }
        });
      }
      if (sheet.kind === "protocol" || sheet.kind === "document") {
        for (const page of M.sheetPages(sheet)) formIssues(sheet, page, warnings);
        duplicateBlockIssues(sheet, warnings);
      }
    }
    const participantIds = new Map();
    for (const sheet of sheets) {
      if (sheet.kind !== "biography" && sheet.kind !== "card") continue;
      const id = M.participantSheetIdCode(sheet);
      if (!id) {
        warnings.push(issue("participantIdMissing", L("У участника не указан ID: «{name}».", { name: labelOf(sheet) })));
        continue;
      }
      if (participantIds.has(id)) {
        warnings.push(issue(
          "participantIdDuplicate",
          L("Повторяется ID {id}: «{first}» и «{second}».", {
            id,
            first: labelOf(participantIds.get(id)),
            second: labelOf(sheet)
          })
        ));
      } else {
        participantIds.set(id, sheet);
      }
    }
    if (!sheets.length) warnings.push(issue("noSheets", L("В проекте нет листов.")));

    translationIssues(project, general, sheets, blocking);

    return { blocking, warnings };
  }

  NS.check = { check };
})(typeof window !== "undefined" ? window : globalThis);
