// Проверка листа «Документ», версионных форм и структурных проверок без браузера.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import assert from "node:assert/strict";

const root = path.resolve(import.meta.dirname, "..", "app");
const files = [
  "site/assets/editor/ui/i18n-data.js",
  "site/assets/editor/ui/i18n.js",
  "site/assets/editor/core/util.js",
  "site/assets/editor/core/model.js",
  "site/assets/editor/core/forms.js",
  "site/assets/editor/core/templates.js",
  "site/assets/editor/core/check.js"
];

const context = {
  console,
  crypto: globalThis.crypto,
  Date,
  Math,
  JSON,
  Map,
  Set,
  String,
  Number,
  Array,
  Object,
  Boolean,
  RegExp
};
context.globalThis = context;
context.window = context;
vm.createContext(context);
for (const file of files) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}

const NS = context.UNKEditor;
NS.i18n.setLang("ru");
const M = NS.model;
const F = NS.forms;
const V = NS.check;

const clone = (value) => JSON.parse(JSON.stringify(value));
const plain = (value) => JSON.parse(JSON.stringify(value));
const warningCodes = (report) => report.warnings.map((item) => item.code);
const formTemplate = F.get("witness-protocol-1959-v1");
const prosecutorTemplate = F.get("witness-protocol-prosecutor-1959-v1");
const flexTemplate = F.get("witness-protocol-1959-flex-v1");
const continuationTemplate = F.get("witness-continuation-1959-v1");
assert.ok(formTemplate && prosecutorTemplate && flexTemplate && continuationTemplate);

function checkSheet(sheet) {
  const project = {
    id: "prj_check_" + sheet.id,
    title: "Проверка",
    template: "blank",
    originLang: "ru",
    minEditorVersion: M.EDITOR_VERSION,
    nodes: [sheet],
    log: [],
    rev: 0
  };
  return V.check(project);
}

function rawProtocolSheet(id, pages, blocks, translations) {
  return {
    id,
    type: "sheet",
    kind: "protocol",
    title: "Форма",
    blocks: blocks || [],
    links: [],
    translations: translations || {},
    protocol: { pages: pages || [] }
  };
}

// 1. Создание, размещение и метаданные документа.
const docProject = M.createProject({ template: "blank", title: "Документы" });
const bookSection = M.addSection(docProject, "book", "Книга");
const participants = M.addStorageSection(docProject, "participants");
const firstDoc = M.addDocumentSheet(docProject, bookSection.id, "Том II, л. 1");
assert.equal(firstDoc.kind, "document");
assert.equal(firstDoc.type, "sheet");
assert.equal(firstDoc.pages.length, 0);
assert.equal(firstDoc.document.schema, 1);
assert.equal(firstDoc.document.originLang, "");
assert.equal(bookSection.children.length, 1);
assert.equal(M.countDocumentSheets(docProject), 1);
const participantDoc = M.addDocumentSheet(docProject, participants.id, "Не в участники");
assert.equal(M.countDocumentSheets(docProject), 2);
assert.equal((participants.children || []).length, 0);
assert.equal(docProject.nodes.includes(participantDoc), true);
const rootDoc = M.addDocumentSheet(docProject, null);
assert.equal(rootDoc.title, "Документ 3");
assert.equal(M.sheetPages(firstDoc).length, 0);
assert.equal(M.documentPages(firstDoc).length, 0);
assert.equal(M.pageMissing(null), false);
assert.equal(M.pageForm({}), null);
assert.equal(M.pageTextBlock(firstDoc, { blockId: "none" }), null);
assert.deepEqual(plain(M.pageFieldBlocks(firstDoc, {})), []);
assert.deepEqual(plain(M.pageBlockIds({})), []);

const metaSheet = M.createDocumentSheet("Мета", {
  key: "volume-2/case-files-volume-2-1",
  volume: "II",
  originLang: "en",
  docType: "expert-act",
  subtype: "forensic-medical",
  archivalRef: { sheet: "36–39", from: 36, to: 39 },
  dateText: "28.02.1959",
  dateNormalized: "1959-02-28",
  author: "Автор",
  institution: "Учреждение",
  source: { enUrl: "https://example.test/en", note: "примечание" },
  rights: "PD",
  aliases: ["alias-1", "", "alias-2", 5],
  aggregate: true,
  notes: "Заметка",
  extraField: "сохранить"
});
assert.equal(metaSheet.document.schema, 1);
assert.equal(metaSheet.document.key, "volume-2/case-files-volume-2-1");
assert.equal(metaSheet.document.volume, "II");
assert.equal(metaSheet.document.originLang, "en");
assert.equal(metaSheet.document.docType, "expert-act");
assert.equal(metaSheet.document.subtype, "forensic-medical");
assert.deepEqual(plain(metaSheet.document.archivalRef), { sheet: "36–39", from: 36, to: 39 });
assert.equal(metaSheet.document.dateText, "28.02.1959");
assert.equal(metaSheet.document.dateNormalized, "1959-02-28");
assert.equal(metaSheet.document.author, "Автор");
assert.equal(metaSheet.document.institution, "Учреждение");
assert.deepEqual(plain(metaSheet.document.source), {
  ruUrl: "", enUrl: "https://example.test/en", retrievedAt: "", note: "примечание"
});
assert.equal(metaSheet.document.rights, "PD");
assert.deepEqual(plain(metaSheet.document.aliases), ["alias-1", "alias-2"]);
assert.equal(metaSheet.document.aggregate, true);
assert.equal(metaSheet.document.notes, "Заметка");
assert.equal(metaSheet.document.extraField, "сохранить");

const emptyMeta = M.normalizeDocumentMeta({ originLang: "xx", archivalRef: { from: "36", to: "" } });
assert.equal(emptyMeta.schema, 1);
assert.equal(emptyMeta.key, "");
assert.equal(emptyMeta.originLang, "");
assert.equal(emptyMeta.aggregate, false);
assert.equal(emptyMeta.source.ruUrl, "");
assert.deepEqual(plain(emptyMeta.archivalRef), { sheet: "", from: 36, to: null });
assert.deepEqual(plain(emptyMeta.aliases), []);

// 2. Страницы документа: виды, статусы по умолчанию, пропуски.
const pageSheet = M.createDocumentSheet("Страницы", { key: "k", originLang: "ru" });
const textPage = M.createDocumentPage(pageSheet, {
  label: "л. 1", side: "recto", sourceAnchor: "anchor-1",
  scanFileId: "file_scan_1", scanWidth: 1200, scanHeight: 1800, text: "Текст страницы"
});
assert.equal(textPage.scanStatus, "present");
assert.equal(textPage.textStatus, "transcribed");
assert.ok(textPage.blockId);
assert.equal(M.pageTextBlock(pageSheet, textPage).text, "Текст страницы");
assert.equal(M.sheetPages(pageSheet)[0], textPage);
const emptyPage = M.createDocumentPage(pageSheet, { label: "л. 2" });
assert.equal(emptyPage.scanStatus, "none");
assert.equal(emptyPage.textStatus, "none");
assert.ok(emptyPage.blockId);
assert.equal(M.pageTextBlock(pageSheet, emptyPage).text, "");
const nonePage = M.createDocumentPage(pageSheet, { label: "л. 3", textStatus: "none" });
assert.equal(nonePage.blockId, undefined);
const illegiblePage = M.createDocumentPage(pageSheet, { label: "л. 4", textStatus: "illegible" });
assert.equal(illegiblePage.blockId, undefined);
assert.equal(illegiblePage.textStatus, "illegible");
const pendingPage = M.createDocumentPage(pageSheet, { label: "л. 5", scanStatus: "pending", textStatus: "pending" });
assert.equal(pendingPage.scanStatus, "pending");
assert.equal(pendingPage.textStatus, "pending");
assert.equal(pendingPage.blockId, undefined);
const missingPage = M.createDocumentPage(pageSheet, {
  missing: true, missingLabel: "л. 6 отсутствует", scanFileId: "ignored", text: "не должно быть"
});
assert.equal(missingPage.missing, true);
assert.equal(missingPage.missingLabel, "л. 6 отсутствует");
assert.equal(missingPage.scanFileId, "");
assert.equal(missingPage.scanStatus, "none");
assert.equal(missingPage.textStatus, "none");
assert.equal(missingPage.blockId, undefined);
assert.equal(missingPage.form, undefined);
assert.equal(M.pageMissing(missingPage), true);
assert.equal(pageSheet.pages.length, 6);

const normalizedPages = M.normalizeSheet(clone(pageSheet));
assert.equal(normalizedPages.kind, "document");
assert.equal(normalizedPages.document.key, "k");
assert.equal(normalizedPages.document.schema, 1);
assert.equal(normalizedPages.pages.length, 6);
assert.equal(normalizedPages.pages[0].blockId, textPage.blockId);
assert.equal(M.pageTextBlock(normalizedPages, normalizedPages.pages[0]).text, "Текст страницы");
assert.equal(normalizedPages.pages[0].label, "л. 1");
assert.equal(normalizedPages.pages[0].side, "recto");
assert.equal(normalizedPages.pages[0].sourceAnchor, "anchor-1");
assert.equal(normalizedPages.pages[0].scanStatus, "present");
assert.equal(normalizedPages.pages[0].textStatus, "transcribed");
assert.equal(normalizedPages.pages[1].blockId, emptyPage.blockId);
assert.equal(normalizedPages.pages[1].textStatus, "none");
assert.equal(normalizedPages.pages[2].blockId, undefined);
assert.equal(normalizedPages.pages[2].textStatus, "none");
assert.equal(normalizedPages.pages[3].textStatus, "illegible");
assert.equal(normalizedPages.pages[4].scanStatus, "pending");
assert.equal(normalizedPages.pages[4].textStatus, "pending");
assert.equal(normalizedPages.pages[5].missing, true);
assert.equal(normalizedPages.pages[5].missingLabel, "л. 6 отсутствует");
assert.equal(normalizedPages.pages[5].blockId, undefined);

const pageProject = M.createProject({ template: "blank" });
pageProject.nodes.push(pageSheet);
const normalizedPageProject = M.normalizeProject(clone(pageProject));
const normalizedPageSheet = normalizedPageProject.nodes.find((node) => node.type === "sheet");
assert.equal(normalizedPageSheet.kind, "document");
assert.equal(normalizedPageSheet.pages.length, 6);
assert.equal(normalizedPageSheet.document.key, "k");
assert.deepEqual(plain(M.normalizeProject(clone(normalizedPageProject))), plain(normalizedPageProject));

const duplicateIds = M.normalizeSheet({
  id: "sht_dup_pages",
  type: "sheet",
  kind: "document",
  title: "Дубли",
  document: {},
  pages: [
    { id: "pg_same", blockId: "blk_a", textStatus: "transcribed" },
    { id: "pg_same", blockId: "blk_b", textStatus: "transcribed" }
  ],
  blocks: [
    { id: "blk_a", type: "text", text: "Первый" },
    { id: "blk_b", type: "text", text: "Второй" }
  ],
  links: [],
  translations: {}
});
assert.equal(duplicateIds.pages.length, 2);
assert.equal(new Set(duplicateIds.pages.map((page) => page.id)).size, 2);
assert.equal(M.pageTextBlock(duplicateIds, duplicateIds.pages[0]).text, "Первый");
assert.equal(M.pageTextBlock(duplicateIds, duplicateIds.pages[1]).text, "Второй");

// 3. Замена страниц: старые блоки и переводы удаляются, document не меняется.
const replaceSheet = M.createDocumentSheet("Замена", { key: "keep-me", originLang: "ru" });
const oldTextPage = M.createDocumentPage(replaceSheet, { text: "Старый текст" });
const oldBlockId = oldTextPage.blockId;
M.createDocumentPage(replaceSheet, { missing: true, missingLabel: "Старый пропуск" });
replaceSheet.translations.en = { title: "Title", blocks: { [oldBlockId]: "Old text" } };
replaceSheet.blocks.push({ id: "blk_orphan", type: "text", text: "Старый orphan" });
replaceSheet.translations.en.blocks.blk_orphan = "Old orphan";
const metaBeforeReplace = clone(replaceSheet.document);
const replaced = M.replaceDocumentPages(replaceSheet, [
  { label: "л. 1", side: "recto", scanFileId: "f1", scanWidth: 100, scanHeight: 200, text: "Новый текст" },
  { label: "л. 2", sourceAnchor: "a2", textStatus: "none", scanStatus: "pending" },
  { label: "л. 3", missing: true, missingLabel: "Нет листа" }
]);
assert.equal(replaced.length, 3);
assert.equal(replaceSheet.pages.length, 3);
assert.equal(replaceSheet.blocks.length, 1);
assert.equal(replaceSheet.blocks.some((block) => block.id === oldBlockId), false);
assert.equal(replaceSheet.blocks.some((block) => block.id === "blk_orphan"), false);
assert.equal(replaceSheet.translations.en.blocks[oldBlockId], undefined);
assert.equal(replaceSheet.translations.en.blocks.blk_orphan, undefined);
assert.equal(replaceSheet.translations.en.title, "Title");
assert.deepEqual(plain(replaceSheet.document), plain(metaBeforeReplace));
assert.equal(replaceSheet.pages[0].textStatus, "transcribed");
assert.equal(M.pageTextBlock(replaceSheet, replaceSheet.pages[0]).text, "Новый текст");
assert.equal(replaceSheet.pages[1].blockId, undefined);
assert.equal(replaceSheet.pages[1].scanStatus, "pending");
assert.equal(replaceSheet.pages[2].missing, true);
assert.equal(replaceSheet.pages[2].missingLabel, "Нет листа");

const formReplaceSheet = M.createDocumentSheet("Замена формы", { key: "fr" });
M.replaceDocumentPages(formReplaceSheet, [
  { label: "л. 1", form: { templateId: formTemplate.id, templateVersion: formTemplate.version, values: { fio: "Из замены" } } }
]);
assert.equal(formReplaceSheet.pages.length, 1);
assert.equal(M.pageForm(formReplaceSheet.pages[0]).templateId, formTemplate.id);
assert.equal(M.pageFieldBlock(formReplaceSheet, formReplaceSheet.pages[0], "fio").text, "Из замены");

// 4. removeFile очищает сканы документа и портрет биографии.
const fileProject = M.createProject({ template: "blank" });
const scansSection = M.ensureScanSection(fileProject);
scansSection.files.push({ id: "file_doc_scan", name: "scan.jpg", mime: "image/jpeg", size: 10 });
const bioSheet = M.createBiographySheet("Биография");
bioSheet.bio.portraitFileId = "file_doc_scan";
fileProject.nodes.push(bioSheet);
const removeDocSheet = M.createDocumentSheet("Документ");
const removeDocPage = M.createDocumentPage(removeDocSheet, { scanFileId: "file_doc_scan", text: "Текст" });
fileProject.nodes.push(removeDocSheet);
const removed = M.removeFile(fileProject, "file_doc_scan");
assert.ok(removed);
assert.equal(removeDocPage.scanFileId, "");
assert.equal(bioSheet.bio.portraitFileId, "");

// 5. Пропуск нельзя превратить в форму; неизвестные значения отклоняются.
const noFormSheet = M.createDocumentSheet("Пропуск");
const noFormPage = M.createDocumentPage(noFormSheet, { missing: true });
assert.throws(() => M.setPageForm(noFormSheet, noFormPage, formTemplate, {}));
assert.equal(noFormPage.form, undefined);
assert.equal(noFormSheet.blocks.length, 0);
const protocolNoFormSheet = M.createProtocolSheet("Протокол-пропуск");
const protocolNoFormPage = M.createMissingProtocolPage(protocolNoFormSheet, "нет");
assert.throws(() => M.setProtocolPageForm(protocolNoFormSheet, protocolNoFormPage, formTemplate, {}));
assert.equal(protocolNoFormPage.form, undefined);

const rejectSheet = M.createProtocolSheet("Отклонение");
const rejectPage = M.protocolPages(rejectSheet)[0];
assert.throws(
  () => M.setPageForm(rejectSheet, rejectPage, formTemplate, { noSuchField: "x" }),
  (error) => error.message.includes("noSuchField") && error.message.includes("fio")
);
assert.equal(M.pageForm(rejectPage), null);
const rejectPageCount = M.protocolPages(rejectSheet).length;
assert.throws(
  () => M.createProtocolFormPage(rejectSheet, formTemplate, "scan", 10, 10, { noSuchField: "x" }),
  (error) => error.message.includes("noSuchField") && error.message.includes("fio")
);
assert.equal(M.protocolPages(rejectSheet).length, rejectPageCount);

// 6. Повторное применение той же формы сохраняет блоки, значения и переводы.
const sameSheet = M.createDocumentSheet("Та же форма");
const samePage = M.createDocumentPage(sameSheet, { text: "Был текст" });
M.setPageForm(sameSheet, samePage, formTemplate, { fio: "Иванов", nationality: "русский" });
assert.equal(M.pageForm(samePage).templateId, formTemplate.id);
assert.equal(M.pageForm(samePage).templateVersion, formTemplate.version);
assert.equal(M.pageFieldBlocks(sameSheet, samePage).length, F.fieldIds(formTemplate).length);
assert.equal(M.pageFieldBlock(sameSheet, samePage, "fio").text, "Иванов");
assert.equal(M.pageTextBlock(sameSheet, samePage), null);
const fioBlockId = samePage.form.fields.fio;
const nationalityBlockId = samePage.form.fields.nationality;
sameSheet.translations.en = {
  title: "Form",
  blocks: { [fioBlockId]: "Ivanov", [nationalityBlockId]: "Russian" }
};
const blockIdsBefore = clone(samePage.form.fields);
const blockCountBefore = sameSheet.blocks.length;
M.setPageForm(sameSheet, samePage, formTemplate, { fio: "Петров" });
assert.deepEqual(plain(samePage.form.fields), plain(blockIdsBefore));
assert.equal(sameSheet.blocks.length, blockCountBefore);
assert.equal(M.pageFieldBlock(sameSheet, samePage, "fio").text, "Петров");
assert.equal(M.pageFieldBlock(sameSheet, samePage, "nationality").text, "русский");
assert.equal(sameSheet.translations.en.blocks[fioBlockId], "Ivanov");
assert.equal(sameSheet.translations.en.blocks[nationalityBlockId], "Russian");
assert.equal(sameSheet.translations.en.title, "Form");

// 7. Смена версии и шаблона переносит общие fieldId вместе с переводами.
const versionSheet = M.createProtocolSheet("Версия");
const versionPage = M.protocolPages(versionSheet)[0];
M.setPageForm(versionSheet, versionPage, formTemplate, { fio: "Иванов", nationality: "русский" });
const primaryFio = versionPage.form.fields.fio;
const primaryNationality = versionPage.form.fields.nationality;
const primaryLast = versionPage.form.fields.signature;
M.pageFieldBlock(versionSheet, versionPage, "fio").text = "Сохранённое ФИО";
versionSheet.translations.en = {
  title: "Version",
  blocks: { [primaryFio]: "Kept name", [primaryNationality]: "Kept nationality", [primaryLast]: "Kept signature" }
};
M.setPageForm(versionSheet, versionPage, prosecutorTemplate, { nationality: "украинец" });
assert.equal(versionPage.form.templateId, prosecutorTemplate.id);
assert.equal(versionPage.form.templateVersion, prosecutorTemplate.version);
assert.equal(versionPage.form.fields.fio, primaryFio);
assert.equal(versionPage.form.fields.nationality, primaryNationality);
assert.equal(versionPage.form.fields.signature, primaryLast);
assert.equal(M.pageFieldBlock(versionSheet, versionPage, "fio").text, "Сохранённое ФИО");
assert.equal(M.pageFieldBlock(versionSheet, versionPage, "nationality").text, "украинец");
assert.equal(versionSheet.translations.en.blocks[primaryFio], "Kept name");
assert.equal(versionSheet.translations.en.blocks[primaryNationality], "Kept nationality");
assert.equal(versionSheet.translations.en.blocks[primaryLast], "Kept signature");

const flexSheet = M.createProtocolSheet("Смена шаблона");
const flexPage = M.protocolPages(flexSheet)[0];
M.setPageForm(flexSheet, flexPage, formTemplate, {
  fio: "Петров", prosecutorCity: "Свердловск", nationality: "русский"
});
const oldFlexFields = clone(flexPage.form.fields);
flexSheet.translations.en = {
  title: "Change",
  blocks: {
    [oldFlexFields.fio]: "Petrov",
    [oldFlexFields.prosecutorCity]: "Sverdlovsk",
    [oldFlexFields.nationality]: "Russian"
  }
};
M.setPageForm(flexSheet, flexPage, flexTemplate, { fio: "Сидоров" });
assert.equal(flexPage.form.templateId, flexTemplate.id);
assert.equal(flexPage.form.templateVersion, flexTemplate.version);
assert.equal(flexPage.form.fields.fio, oldFlexFields.fio);
assert.equal(flexPage.form.fields.nationality, oldFlexFields.nationality);
assert.equal(M.pageFieldBlock(flexSheet, flexPage, "fio").text, "Сидоров");
assert.equal(M.pageFieldBlock(flexSheet, flexPage, "nationality").text, "русский");
assert.equal(flexSheet.translations.en.blocks[oldFlexFields.fio], "Petrov");
assert.equal(flexSheet.translations.en.blocks[oldFlexFields.nationality], "Russian");
assert.equal("prosecutorCity" in flexPage.form.fields, false);
assert.equal(flexSheet.blocks.some((block) => block.id === oldFlexFields.prosecutorCity), false);
assert.equal(flexSheet.translations.en.blocks[oldFlexFields.prosecutorCity], undefined);
assert.ok(flexPage.form.fields.officialLine);
assert.ok(M.pageFieldBlock(flexSheet, flexPage, "officialLine"));
assert.equal(flexSheet.blocks.filter((block) => block.type === "text").length, F.fieldIds(flexTemplate).length);

// 8. Неизвестные поля и неподдерживаемые версии не теряются при нормализации.
const customRaw = rawProtocolSheet(
  "sht_custom_fields",
  [{
    id: "pg_custom",
    scanFileId: "scan",
    form: {
      templateId: formTemplate.id,
      templateVersion: formTemplate.version,
      fields: { fio: "blk_custom_fio", myCustomField: "blk_custom_unknown" }
    }
  }],
  [
    { id: "blk_custom_fio", type: "text", text: "Иванов" },
    { id: "blk_custom_unknown", type: "text", text: "Неизвестное поле" }
  ]
);
const customNormalized = M.normalizeSheet(clone(customRaw));
const customPage = customNormalized.protocol.pages[0];
assert.equal(customPage.form.fields.fio, "blk_custom_fio");
assert.equal(customPage.form.fields.myCustomField, "blk_custom_unknown");
assert.equal(M.pageFieldBlock(customNormalized, customPage, "myCustomField").text, "Неизвестное поле");
for (const fieldId of F.fieldIds(formTemplate)) {
  assert.ok(fieldId in customPage.form.fields, "потеряно поле бланка: " + fieldId);
}
assert.ok(customPage.form.fields.nationality);
assert.equal(M.pageFieldBlock(customNormalized, customPage, "nationality").text, "");
assert.equal(
  customNormalized.blocks.length,
  2 + F.fieldIds(formTemplate).filter((fieldId) => fieldId !== "fio").length
);

const unknownRaw = rawProtocolSheet(
  "sht_unknown_template",
  [{
    id: "pg_unknown",
    form: { templateId: "no-such-template", templateVersion: 1, fields: { foo: "blk_unknown_foo" } }
  }],
  [{ id: "blk_unknown_foo", type: "text", text: "Сырое поле" }]
);
const unknownNormalized = M.normalizeSheet(clone(unknownRaw));
const unknownPage = unknownNormalized.protocol.pages[0];
assert.deepEqual(plain(unknownPage.form), {
  templateId: "no-such-template",
  templateVersion: 1,
  fields: { foo: "blk_unknown_foo" }
});
assert.equal(M.pageFieldBlock(unknownNormalized, unknownPage, "foo").text, "Сырое поле");
assert.ok(warningCodes(checkSheet(unknownNormalized)).includes("formUnknownTemplate"));
assert.equal(warningCodes(checkSheet(unknownNormalized)).includes("formVersionUnsupported"), false);

const badVersionRaw = rawProtocolSheet(
  "sht_bad_version",
  [{
    id: "pg_bad_version",
    form: {
      templateId: formTemplate.id,
      templateVersion: formTemplate.version + 100,
      fields: { fio: "blk_bad_fio", extraRaw: "blk_bad_extra" }
    }
  }],
  [
    { id: "blk_bad_fio", type: "text", text: "Иванов" },
    { id: "blk_bad_extra", type: "text", text: "Сырое" }
  ]
);
const badVersionNormalized = M.normalizeSheet(clone(badVersionRaw));
const badVersionPage = badVersionNormalized.protocol.pages[0];
assert.equal(badVersionPage.form.templateVersion, formTemplate.version + 100);
assert.deepEqual(plain(badVersionPage.form.fields), { fio: "blk_bad_fio", extraRaw: "blk_bad_extra" });
assert.equal("nationality" in badVersionPage.form.fields, false);
assert.equal(M.pageFieldBlock(badVersionNormalized, badVersionPage, "fio").text, "Иванов");
assert.ok(warningCodes(checkSheet(badVersionNormalized)).includes("formVersionUnsupported"));
assert.equal(warningCodes(checkSheet(badVersionNormalized)).includes("formUnknownTemplate"), false);

// 9. Коллизия blockId между полями и страницами: клонируем текст, данные не теряем.
const collisionRaw = rawProtocolSheet(
  "sht_collision",
  [
    {
      id: "pg_collision_form",
      form: {
        templateId: formTemplate.id,
        templateVersion: formTemplate.version,
        fields: {
          fio: "blk_shared",
          nationality: "blk_shared",
          party: "blk_shared_2",
          education: "blk_shared_2"
        }
      }
    },
    { id: "pg_collision_text", blockId: "blk_shared_2" }
  ],
  [
    { id: "blk_shared", type: "text", text: "Общий текст" },
    { id: "blk_shared_2", type: "text", text: "Второй общий текст" }
  ],
  { en: { title: "", blocks: { blk_shared: "Shared text", blk_shared_2: "Second shared" } } }
);
const collisionNormalized = M.normalizeSheet(clone(collisionRaw));
const collisionFormPage = collisionNormalized.protocol.pages[0];
const collisionTextPage = collisionNormalized.protocol.pages[1];
const collisionFieldIds = Object.values(collisionFormPage.form.fields);
assert.equal(new Set(collisionFieldIds).size, collisionFieldIds.length);
assert.notEqual(collisionFormPage.form.fields.fio, collisionFormPage.form.fields.nationality);
assert.equal(M.pageFieldBlock(collisionNormalized, collisionFormPage, "fio").text, "Общий текст");
assert.equal(M.pageFieldBlock(collisionNormalized, collisionFormPage, "nationality").text, "Общий текст");
assert.equal(M.pageFieldBlock(collisionNormalized, collisionFormPage, "party").text, "Второй общий текст");
assert.equal(M.pageFieldBlock(collisionNormalized, collisionFormPage, "education").text, "Второй общий текст");
assert.notEqual(collisionTextPage.blockId, "blk_shared_2");
assert.equal(M.pageTextBlock(collisionNormalized, collisionTextPage).text, "Второй общий текст");
assert.equal(collisionNormalized.translations.en.blocks[collisionFormPage.form.fields.nationality], "Shared text");
assert.equal(collisionNormalized.translations.en.blocks[collisionTextPage.blockId], "Second shared");
assert.ok(collisionNormalized.blocks.some((block) => block.id === "blk_shared" && block.text === "Общий текст"));

// 10. Проверки документа: пропуск, скан, текст, содержимое листа.
const warnSheet = M.createDocumentSheet("Предупреждения");
M.createDocumentPage(warnSheet, { label: "A", textStatus: "transcribed" });
M.createDocumentPage(warnSheet, { label: "B", scanStatus: "missing", text: "Есть текст" });
M.createDocumentPage(warnSheet, { label: "C", textStatus: "none" });
M.createDocumentPage(warnSheet, { label: "D", missing: true, missingLabel: "Вырвана" });
const documentWarnings = warningCodes(checkSheet(warnSheet));
assert.equal(documentWarnings.filter((code) => code === "documentNoText").length, 1);
assert.equal(documentWarnings.filter((code) => code === "documentNoScan").length, 1);
assert.equal(documentWarnings.filter((code) => code === "documentPageMissing").length, 1);
assert.equal(documentWarnings.includes("emptySheet"), false);
assert.equal(documentWarnings.some((code) => code.startsWith("protocol")), false);

const emptyDocument = M.createDocumentSheet("Пустой документ");
assert.ok(warningCodes(checkSheet(emptyDocument)).includes("emptySheet"));
const scanOnlyDocument = M.createDocumentSheet("Только скан");
M.createDocumentPage(scanOnlyDocument, { scanFileId: "scan-only", textStatus: "none" });
assert.equal(warningCodes(checkSheet(scanOnlyDocument)).includes("emptySheet"), false);
const formOnlyDocument = M.createDocumentSheet("Только форма");
const formOnlyPage = M.createDocumentPage(formOnlyDocument, { textStatus: "none" });
M.setPageForm(formOnlyDocument, formOnlyPage, continuationTemplate, { testimony: "Показания" });
assert.equal(warningCodes(checkSheet(formOnlyDocument)).includes("emptySheet"), false);

// 11. Структурные проверки форм.
const unknownFormSheet = rawProtocolSheet(
  "sht_form_unknown",
  [{ id: "pg_form_unknown", form: { templateId: "no-such-template", templateVersion: 1, fields: {} } }],
  []
);
const unknownFormWarnings = warningCodes(checkSheet(unknownFormSheet));
assert.ok(unknownFormWarnings.includes("formUnknownTemplate"));
assert.equal(unknownFormWarnings.includes("formVersionUnsupported"), false);

const badVersionFormSheet = rawProtocolSheet(
  "sht_form_bad_version",
  [{
    id: "pg_form_bad_version",
    form: { templateId: formTemplate.id, templateVersion: 999, fields: { fio: "blk_bv_fio" } }
  }],
  [{ id: "blk_bv_fio", type: "text", text: "Текст" }]
);
const badVersionWarnings = warningCodes(checkSheet(badVersionFormSheet));
assert.ok(badVersionWarnings.includes("formVersionUnsupported"));
assert.equal(badVersionWarnings.includes("formUnknownTemplate"), false);
assert.equal(badVersionWarnings.includes("formFieldMissing"), false);

const missingFieldSheet = rawProtocolSheet(
  "sht_form_missing_fields",
  [{
    id: "pg_form_missing_fields",
    form: {
      templateId: formTemplate.id,
      templateVersion: formTemplate.version,
      fields: { fio: "blk_mf_fio", nationality: "blk_mf_absent" }
    }
  }],
  [{ id: "blk_mf_fio", type: "text", text: "Текст" }]
);
const missingFieldWarnings = warningCodes(checkSheet(missingFieldSheet));
assert.ok(missingFieldWarnings.includes("formFieldMissing"));
assert.ok(missingFieldWarnings.includes("formBlockMissing"));

const emptyFormSheet = rawProtocolSheet(
  "sht_form_empty",
  [{
    id: "pg_form_empty",
    form: {
      templateId: continuationTemplate.id,
      templateVersion: continuationTemplate.version,
      fields: { testimony: "blk_fe_testimony" }
    }
  }],
  [{ id: "blk_fe_testimony", type: "text", text: "" }]
);
const emptyFormWarnings = warningCodes(checkSheet(emptyFormSheet));
assert.ok(emptyFormWarnings.includes("formEmpty"));
assert.equal(emptyFormWarnings.includes("formFieldMissing"), false);
assert.equal(emptyFormWarnings.includes("formBlockMissing"), false);

const duplicateFormSheet = rawProtocolSheet(
  "sht_form_duplicate",
  [{
    id: "pg_form_duplicate",
    form: {
      templateId: formTemplate.id,
      templateVersion: formTemplate.version,
      fields: { fio: "blk_dup", nationality: "blk_dup" }
    }
  }],
  [{ id: "blk_dup", type: "text", text: "Текст" }]
);
const duplicateFormWarnings = warningCodes(checkSheet(duplicateFormSheet));
assert.ok(duplicateFormWarnings.includes("formDuplicateBlock"));

const duplicateAcrossPagesSheet = rawProtocolSheet(
  "sht_form_duplicate_pages",
  [
    {
      id: "pg_dup_a",
      form: {
        templateId: continuationTemplate.id,
        templateVersion: continuationTemplate.version,
        fields: { testimony: "blk_dup_pages" }
      }
    },
    { id: "pg_dup_b", blockId: "blk_dup_pages" }
  ],
  [{ id: "blk_dup_pages", type: "text", text: "Текст" }]
);
assert.ok(warningCodes(checkSheet(duplicateAcrossPagesSheet)).includes("formDuplicateBlock"));

const emptyDocumentForm = M.createDocumentSheet("Пустая форма документа");
const emptyDocumentFormPage = M.createDocumentPage(emptyDocumentForm, { textStatus: "none" });
M.setPageForm(emptyDocumentForm, emptyDocumentFormPage, continuationTemplate, {});
assert.ok(warningCodes(checkSheet(emptyDocumentForm)).includes("formEmpty"));

// 12. Язык-источник документа определяет требуемые переводы; подписи полей — по точной версии.
const originProject = {
  id: "prj_origin_doc",
  title: "Переводы",
  template: "blank",
  originLang: "ru",
  minEditorVersion: M.EDITOR_VERSION,
  nodes: [],
  log: [],
  rev: 0
};
const englishDoc = M.createDocumentSheet("Doc Source", { key: "en-doc", originLang: "en" });
const englishPage = M.createDocumentPage(englishDoc, { text: "Source text" });
originProject.nodes.push(englishDoc);
let originReport = V.check(originProject);
let docMessages = originReport.blocking.filter((item) =>
  item.code === "translationMissing" && item.message.includes("Doc Source"));
assert.equal(docMessages.length, 9);
assert.ok(docMessages.some((item) => item.message.includes("Русский")));
assert.equal(docMessages.some((item) => item.message.includes("English")), false);
for (const lang of M.LANGS.map((item) => item.code).filter((code) => code !== "en")) {
  englishDoc.translations[lang] = {
    title: "Title " + lang,
    blocks: { [englishPage.blockId]: "Block " + lang }
  };
}
originReport = V.check(originProject);
docMessages = originReport.blocking.filter((item) =>
  item.code === "translationMissing" && item.message.includes("Doc Source"));
assert.equal(docMessages.length, 0);

const labelDoc = M.createDocumentSheet("Форма-док", { key: "label-doc", originLang: "en" });
const labelPage = M.createDocumentPage(labelDoc, { textStatus: "none" });
M.setPageForm(labelDoc, labelPage, continuationTemplate, { testimony: "Показания" });
const labelProject = {
  id: "prj_label_doc",
  title: "Подписи",
  template: "blank",
  originLang: "ru",
  nodes: [labelDoc],
  log: [],
  rev: 0
};
const testimonyLabel = F.fieldLabelFor(continuationTemplate, "testimony", continuationTemplate.originLang || "ru");
const labelMessages = V.check(labelProject).blocking.filter((item) =>
  item.code === "translationMissing" &&
  item.message.includes("Форма-док") &&
  item.message.includes("Русский"));
assert.ok(labelMessages.length > 0);
assert.ok(labelMessages.every((item) => item.message.includes(testimonyLabel)));

assert.equal(M.sheetOriginLang(englishDoc, { originLang: "ru" }), "en");
assert.equal(M.sheetOriginLang(metaSheet, { originLang: "ru" }), "en");
const invalidOriginDoc = M.createDocumentSheet("Без языка", { originLang: "xx" });
assert.equal(M.sheetOriginLang(invalidOriginDoc, { originLang: "ru" }), "ru");
assert.equal(M.sheetOriginLang(M.createSheet("Лист"), { originLang: "ru" }), "ru");

// 13. Замороженный снимок rev 529: нормализация не меняет данные, новые проверки молчат.
// Текущий projects.json растёт после импорта, поэтому берём снимок из бэкапа этапа 0.
const oldSnapshotPath = path.join(root, "backups/stage0-foundation-20261230-120942/projects.json");
if (fs.existsSync(oldSnapshotPath)) {
const database = JSON.parse(fs.readFileSync(oldSnapshotPath, "utf8"));
const target = database.projects && database.projects["prj_f72782ca-8976-4611-9734-4c1af0b046d2"];
assert.ok(target, "проект rev 529 не найден");
assert.equal(target.rev, 529);
const normalizedOld = M.normalizeProject(clone(target));
const oldReport = V.check(normalizedOld);
assert.equal(oldReport.blocking.length, 1483);
assert.equal(oldReport.warnings.length, 7);
const oldWarningCounts = {};
for (const item of oldReport.warnings) oldWarningCounts[item.code] = (oldWarningCounts[item.code] || 0) + 1;
assert.deepEqual(oldWarningCounts, {
  emptySheet: 3,
  protocolNoScan: 1,
  protocolNoText: 2,
  protocolPageMissing: 1
});
assert.equal(oldReport.warnings.some((item) => item.code.startsWith("form") || item.code.startsWith("document")), false);
assert.equal(oldReport.blocking.every((item) => item.code === "translationMissing"), true);

function collectIds(project) {
  const out = { sheets: [], pages: [], blocks: [] };
  const walk = (nodes) => {
    for (const node of (nodes || [])) {
      if (node.type === "sheet") {
        out.sheets.push(node.id + ":" + (node.kind || ""));
        for (const block of (node.blocks || [])) out.blocks.push(block.id);
        for (const page of M.sheetPages(node)) out.pages.push(page.id);
      }
      if (node.type === "section") walk(node.children);
    }
  };
  walk(project.nodes);
  return out;
}
const rawIds = collectIds(target);
const normalizedIds = collectIds(normalizedOld);
assert.deepEqual(normalizedIds, rawIds);
assert.equal(rawIds.sheets.filter((id) => id.endsWith(":protocol")).length, 52);
assert.equal(rawIds.sheets.filter((id) => id.endsWith(":document")).length, 0);
let formPages = 0;
const countForms = (nodes) => {
  for (const node of (nodes || [])) {
    if (node.type === "sheet" && node.kind === "protocol") {
      for (const page of M.protocolPages(node)) if (M.pageForm(page)) formPages += 1;
    }
    if (node.type === "section") countForms(node.children);
  }
};
countForms(normalizedOld.nodes);
assert.equal(formPages, 221);
assert.deepEqual(plain(M.normalizeProject(clone(normalizedOld))), plain(normalizedOld));
} else {
  console.log("editor document: historical rev 529 snapshot skipped (not part of the public repository)");
}

console.log("editor document: ok");
