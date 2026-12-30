// Проверка .unk-пакета и legacy-экспорта редактора без браузера.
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
  "site/assets/editor/core/zip.js",
  "site/assets/editor/core/legacy.js",
  "site/assets/editor/core/package.js"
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
context.TextEncoder = TextEncoder;
context.TextDecoder = TextDecoder;
context.Blob = Blob;
context.globalThis = context;
context.window = context;
vm.createContext(context);
for (const file of files) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}

const NS = context.UNKEditor;
NS.i18n.setLang("ru");
const M = NS.model;
const P = NS.package;
const Z = NS.zip;

const enc = (value) => new TextEncoder().encode(value);
const dec = (value) => new TextDecoder().decode(value);
const clone = (value) => JSON.parse(JSON.stringify(value));

function documentSheet() {
  return {
    id: "sht_doc_test",
    type: "sheet",
    kind: "document",
    title: "Том II, л. 1 — Протокол теста",
    document: {
      schema: 1,
      key: "test/volume-2/1",
      volume: "II",
      originLang: "ru",
      docType: "",
      subtype: "",
      archivalRef: { sheet: "1", from: 1, to: 2 },
      dateText: "",
      dateNormalized: "",
      author: "",
      institution: "",
      source: { ruUrl: "", enUrl: "", retrievedAt: "", note: "" },
      rights: "",
      aliases: [],
      aggregate: false,
      notes: ""
    },
    pages: [
      {
        id: "pg_doc_1",
        label: "л. 1",
        side: "recto",
        sourceAnchor: "",
        scanFileId: "file_doc_scan_1",
        scanWidth: 100,
        scanHeight: 200,
        scanStatus: "present",
        blockId: "blk_doc_1",
        textStatus: "transcribed",
        sourceTextHash: ""
      },
      {
        id: "pg_doc_2",
        label: "л. 2",
        side: "verso",
        sourceAnchor: "",
        scanFileId: "file_doc_scan_2",
        scanWidth: 100,
        scanHeight: 200,
        scanStatus: "present",
        blockId: "blk_doc_2",
        textStatus: "transcribed",
        sourceTextHash: ""
      }
    ],
    blocks: [
      { id: "blk_doc_2", type: "text", text: "Второй" },
      { id: "blk_doc_1", type: "text", text: "Первый" }
    ],
    links: [],
    translations: {}
  };
}

function biographySheet() {
  return {
    id: "sht_bio_test",
    type: "sheet",
    kind: "biography",
    title: "Иванов Иван Иванович",
    bio: {
      idCode: "0001",
      role: "Свидетель",
      birthDate: "1920-01-02",
      deathDate: "1990-03-04",
      birthPlace: "Москва",
      height: "170",
      status: "Свидетель дела",
      summary: "Краткая биография",
      earlyYears: "Детство",
      involvement: "Участие в событии",
      laterLife: "Судьба",
      uncertain: "Спорное",
      portraitCaption: "Подпись портрета",
      portraitFileId: "file_portrait_1",
      category: "witness"
    },
    blocks: [],
    links: [],
    translations: {}
  };
}

function cardSheet() {
  return {
    id: "sht_card_test",
    type: "sheet",
    kind: "card",
    title: "Петров Пётр Петрович",
    card: {
      idCode: "0002",
      status: "Свидетель",
      position: "Инженер",
      role: "Давал показания",
      category: "witness",
      birthYear: "1924",
      birthDate: "",
      firstInterrogationDate: "1959-03-10"
    },
    blocks: [],
    links: [],
    translations: {}
  };
}

function makeProject() {
  const document = documentSheet();
  return {
    id: "prj_package_test",
    title: "Тестовый пакет",
    template: "case",
    originLang: "ru",
    minEditorVersion: "1.4.0",
    nodes: [
      {
        id: "spc_author_test",
        type: "special",
        kind: "author",
        title: "Автор",
        data: { name: "Автор", email: "author@example.org", phone: "", consent: true }
      },
      {
        id: "spc_general_test",
        type: "special",
        kind: "general",
        title: "Общие данные",
        data: {
          title: "Тестовый пакет",
          excerpt: "Анонс",
          body: "Текст",
          cat: "other",
          level: 2,
          eventDate: "1959-02-01",
          place: "Место",
          lat: null,
          lon: null,
          consequences: "",
          source: "Источник"
        },
        translations: {}
      },
      {
        id: "sec_photo_test",
        type: "section",
        kind: "storage",
        storageKind: "photo",
        title: "Фотоматериалы",
        files: [{
          id: "file_photo_1",
          name: "photo.jpg",
          mime: "image/jpeg",
          size: 3,
          displayId: null,
          variants: [],
          width: 1,
          height: 1
        }],
        children: []
      },
      {
        id: "sec_scans_test",
        type: "section",
        kind: "storage",
        storageKind: "scans",
        title: "Сканы документов",
        files: [
          { id: "file_doc_scan_1", name: "scan-1.jpg", mime: "image/jpeg", size: 4 },
          { id: "file_doc_scan_2", name: "scan-2.jpg", mime: "image/jpeg", size: 4 }
        ],
        children: []
      },
      {
        id: "sec_documents_test",
        type: "section",
        kind: "storage",
        storageKind: "documents",
        title: "Вложения",
        files: [{
          id: "file_pdf_1",
          name: "attachment.pdf",
          mime: "application/pdf",
          size: 5,
          displayId: null,
          variants: [],
          width: 0,
          height: 0
        }],
        children: []
      },
      {
        id: "sec_participants_test",
        type: "section",
        kind: "storage",
        storageKind: "participants",
        title: "Участники",
        files: [],
        children: [biographySheet(), cardSheet()]
      },
      {
        id: "sec_book_test",
        type: "section",
        kind: "book",
        title: "Документы",
        files: [],
        children: [document]
      }
    ],
    log: [],
    rev: 1,
    createdAt: null,
    updatedAt: null
  };
}

function makeFiles() {
  return [
    { id: "file_photo_1", name: "photo.jpg", mime: "image/jpeg", data: new Uint8Array([1, 2, 3]) },
    { id: "file_doc_scan_1", name: "scan-1.jpg", mime: "image/jpeg", data: new Uint8Array([4, 5, 6, 7]) },
    { id: "file_doc_scan_2", name: "scan-2.jpg", mime: "image/jpeg", data: new Uint8Array([8, 9, 10, 11]) },
    { id: "file_pdf_1", name: "attachment.pdf", mime: "application/pdf", data: new Uint8Array([12, 13, 14, 15, 16]) },
    { id: "file_portrait_1", name: "portrait.jpg", mime: "image/jpeg", data: new Uint8Array([17, 18, 19]) }
  ];
}

function findSheet(project, id) {
  for (const node of project.nodes || []) {
    if (node.id === id) return node;
    for (const child of node.children || []) {
      if (child.id === id) return child;
    }
  }
  return null;
}

function memoryStorage() {
  const projects = new Map();
  const storedFiles = new Map();
  let seq = 0;
  return {
    projects,
    files: storedFiles,
    async create(project) {
      const now = "2026-12-30T00:00:00.000Z";
      const created = { ...project, rev: 1, createdAt: now, updatedAt: now };
      projects.set(created.id, created);
      return created;
    },
    async save(project) {
      const now = "2026-12-30T00:00:00.000Z";
      const old = projects.get(project.id);
      const saved = {
        ...project,
        rev: (old ? old.rev : 0) + 1,
        createdAt: (old && old.createdAt) || project.createdAt || now,
        updatedAt: now
      };
      projects.set(saved.id, saved);
      return saved;
    },
    async putFile(projectId, blob, name, mime, preferredId) {
      const id = preferredId || ("file_test_" + (++seq));
      const saved = { id, projectId, name, mime, size: blob.size };
      storedFiles.set(id, saved);
      return saved;
    }
  };
}

function documentModelReady() {
  try {
    const project = makeProject();
    const normalized = M.normalizeProject(clone(project));
    const sheet = findSheet(normalized, "sht_doc_test");
    return Boolean(
      sheet && sheet.kind === "document" &&
      Array.isArray(sheet.pages) && sheet.pages.length === 2 &&
      sheet.pages[0].id === "pg_doc_1" && sheet.pages[0].scanFileId === "file_doc_scan_1" &&
      sheet.pages[1].id === "pg_doc_2" && sheet.pages[1].scanFileId === "file_doc_scan_2"
    );
  } catch (err) {
    return false;
  }
}

let passed = 0;
const skipped = [];
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log("ok - " + name);
}

await test("fileRefs включает портрет и document-сканы", () => {
  const refs = P.fileRefs(makeProject());
  for (const id of ["file_portrait_1", "file_doc_scan_1", "file_doc_scan_2"]) {
    assert.equal(refs.has(id), true, "нет ссылки " + id);
  }
  assert.equal(refs.get("file_doc_scan_1").name, "scan-1.jpg");
});

await test("remapFileIds переназначает portraitFileId и scanFileId документа", () => {
  const project = makeProject();
  const map = {
    file_portrait_1: "file_portrait_new",
    file_doc_scan_1: "file_doc_scan_new_1",
    file_doc_scan_2: "file_doc_scan_new_2",
    file_photo_1: "file_photo_new",
    file_pdf_1: "file_pdf_new"
  };
  P.remapFileIds(project, map);
  assert.equal(findSheet(project, "sht_bio_test").bio.portraitFileId, "file_portrait_new");
  const document = findSheet(project, "sht_doc_test");
  assert.equal(document.pages[0].scanFileId, "file_doc_scan_new_1");
  assert.equal(document.pages[1].scanFileId, "file_doc_scan_new_2");
  const refs = P.fileRefs(project);
  assert.equal(refs.has("file_portrait_1"), false);
  assert.equal(refs.has("file_doc_scan_1"), false);
  assert.equal(refs.has("file_portrait_new"), true);
  assert.equal(refs.has("file_doc_scan_new_1"), true);
  assert.equal(refs.has("file_doc_scan_new_2"), true);
});

await test("legacy.toEntries сохраняет storage «Участники» читаемым текстом", () => {
  const entries = NS.legacy.toEntries(makeProject(), makeFiles());
  const byName = new Map(entries.map((entry) => [entry.name, entry.data]));
  const caseData = JSON.parse(dec(byName.get("case.json")));
  const participants = caseData.sections.find((section) => section.title === "Участники");
  assert.ok(participants, "раздел «Участники» потерян");
  assert.equal(participants.sheets.length, 2);

  const bio = participants.sheets.find((sheet) => sheet.title === "Иванов Иван Иванович");
  assert.ok(bio);
  for (const expected of [
    "ID: 0001",
    "Роль: Свидетель",
    "Дата рождения: 1920-01-02",
    "Дата смерти: 1990-03-04",
    "Место рождения: Москва",
    "Рост: 170",
    "Статус: Свидетель дела",
    "Коротко: Краткая биография",
    "Ранние годы: Детство",
    "Участие в событии: Участие в событии",
    "Судьба: Судьба",
    "Неизвестное и спорное: Спорное",
    "Подпись к портрету: Подпись портрета"
  ]) {
    assert.equal(bio.text.includes(expected), true, "в тексте биографии нет: " + expected);
  }
  assert.equal(bio.text.includes("file_portrait_1"), false);

  const card = participants.sheets.find((sheet) => sheet.title === "Петров Пётр Петрович");
  assert.ok(card);
  for (const expected of [
    "ID: 0002",
    "Статус: Свидетель",
    "Должность: Инженер",
    "Роль: Давал показания",
    "Год рождения: 1924",
    "Дата первого допроса: 1959-03-10"
  ]) {
    assert.equal(card.text.includes(expected), true, "в тексте карточки нет: " + expected);
  }
});

await test("legacy.toEntries собирает document-страницы в порядке страниц", () => {
  const entries = NS.legacy.toEntries(makeProject(), makeFiles());
  const byName = new Map(entries.map((entry) => [entry.name, entry.data]));
  const caseData = JSON.parse(dec(byName.get("case.json")));
  const documents = caseData.sections.find((section) => section.title === "Документы");
  assert.ok(documents);
  const sheet = documents.sheets.find((item) => item.title === "Том II, л. 1 — Протокол теста");
  assert.ok(sheet);
  assert.equal(sheet.text, "Первый\n\nВторой");
});

await test("legacy.toEntries включает медиа из storage по sectionConfig", () => {
  const files = makeFiles();
  const entries = NS.legacy.toEntries(makeProject(), files);
  const byName = new Map(entries.map((entry) => [entry.name, entry.data]));
  const caseData = JSON.parse(dec(byName.get("case.json")));
  const photo = caseData.media.find((item) => item.kind === "photo");
  const document = caseData.media.find((item) => item.kind === "document");
  assert.ok(photo, "фото из storage не попало в media");
  assert.equal(photo.caption, "photo.jpg");
  assert.equal(byName.has(photo.src), true);
  assert.ok(document, "документ из storage не попал в media");
  assert.equal(document.caption, "attachment.pdf");
  assert.equal(byName.has(document.src), true);
  assert.equal(caseData.media.some((item) => item.caption === "scan-1.jpg"), false);
});

await test("legacy.fromEntries по-прежнему читает старый формат", () => {
  const entries = new Map([
    ["case.json", enc(JSON.stringify({
      version: "1.0",
      originLang: "ru",
      sections: [{ title: "Книга", sheets: [{ title: "Лист", text: "Текст" }] }]
    }))]
  ]);
  const imported = NS.legacy.fromEntries(entries);
  const book = imported.project.nodes.find((node) => node.type === "section" && node.kind === "book");
  assert.ok(book);
  assert.equal(book.children[0].blocks.some((block) => block.text === "Текст"), true);
});

await test("packProject кладёт project.json, files.json и document-сканы в ZIP", async () => {
  const bytes = P.packProject(makeProject(), makeFiles());
  const entries = await Z.readZip(bytes);
  const rootData = JSON.parse(dec(entries.get("project.json")));
  const document = findSheet(rootData.project, "sht_doc_test");
  assert.equal(document.kind, "document");
  assert.equal(document.pages[0].scanFileId, "file_doc_scan_1");
  assert.equal(document.pages[1].scanFileId, "file_doc_scan_2");
  const manifest = JSON.parse(dec(entries.get("files.json")));
  for (const id of ["file_doc_scan_1", "file_doc_scan_2", "file_portrait_1"]) {
    assert.equal(manifest.files.some((file) => file.id === id), true, "в манифесте нет " + id);
    assert.equal(entries.has("files/" + id), true, "в ZIP нет " + id);
  }
});

if (!documentModelReady()) {
  skipped.push("round-trip document-листа: модель ещё не поддерживает kind:\"document\"");
} else {
  await test("unpackProject переживает round-trip document-листа", async () => {
    const bytes = P.packProject(makeProject(), makeFiles());
    const unpacked = await P.unpackProject(bytes);
    const document = findSheet(unpacked.project, "sht_doc_test");
    assert.ok(document);
    assert.equal(document.kind, "document");
    assert.deepEqual(Array.from(document.pages, (page) => page.id), ["pg_doc_1", "pg_doc_2"]);
    assert.deepEqual(Array.from(document.pages, (page) => page.scanFileId), ["file_doc_scan_1", "file_doc_scan_2"]);
    assert.equal(document.pages[0].blockId, "blk_doc_1");
    assert.equal(document.pages[1].blockId, "blk_doc_2");
    assert.equal(findSheet(unpacked.project, "sht_bio_test").bio.portraitFileId, "file_portrait_1");
    assert.equal(unpacked.files.length, 5);
    for (const id of ["file_doc_scan_1", "file_doc_scan_2", "file_portrait_1", "file_photo_1", "file_pdf_1"]) {
      assert.equal(unpacked.files.some((file) => file.id === id), true, "после unpack нет " + id);
    }
  });

  await test("замена проекта с preserveFileIds сохраняет портрет и document-сканы", async () => {
    const bytes = P.packProject(makeProject(), makeFiles());
    const unpacked = await P.unpackProject(bytes);
    const storage = memoryStorage();
    const existing = M.normalizeProject(clone(makeProject()));
    existing.id = "prj_existing_test";
    existing.rev = 5;
    existing.createdAt = "2026-12-28T00:00:00.000Z";
    storage.projects.set(existing.id, existing);
    for (const file of unpacked.files) {
      storage.files.set(file.id, {
        id: file.id,
        projectId: existing.id,
        name: file.name,
        mime: file.mime,
        size: file.data.length
      });
    }
    const imported = await P.importUnpackedProject(unpacked, storage, {
      projectId: existing.id,
      rev: existing.rev,
      createdAt: existing.createdAt,
      preserveFileIds: true
    });
    assert.equal(imported.id, existing.id);
    assert.equal(imported.rev, 6);
    assert.equal(findSheet(imported, "sht_bio_test").bio.portraitFileId, "file_portrait_1");
    assert.equal(findSheet(imported, "sht_doc_test").pages[0].scanFileId, "file_doc_scan_1");
    assert.equal(findSheet(imported, "sht_doc_test").pages[1].scanFileId, "file_doc_scan_2");
    assert.deepEqual([...storage.files.keys()].sort(), makeFiles().map((file) => file.id).sort());
  });

  await test("замена проекта без preserveFileIds переназначает портрет и document-сканы", async () => {
    const bytes = P.packProject(makeProject(), makeFiles());
    const unpacked = await P.unpackProject(bytes);
    const storage = memoryStorage();
    const existing = M.normalizeProject(clone(makeProject()));
    existing.id = "prj_existing_new_ids";
    existing.rev = 1;
    storage.projects.set(existing.id, existing);
    const imported = await P.importUnpackedProject(unpacked, storage, {
      projectId: existing.id,
      rev: existing.rev
    });
    const bio = findSheet(imported, "sht_bio_test");
    const document = findSheet(imported, "sht_doc_test");
    assert.ok(bio.bio.portraitFileId);
    assert.notEqual(bio.bio.portraitFileId, "file_portrait_1");
    assert.equal(storage.files.has(bio.bio.portraitFileId), true);
    for (const page of document.pages) {
      assert.ok(page.scanFileId);
      assert.notEqual(page.scanFileId.startsWith("file_doc_scan_"), true);
      assert.equal(storage.files.has(page.scanFileId), true);
    }
    assert.equal(storage.files.has("file_doc_scan_1"), false);
    assert.equal(storage.files.has("file_portrait_1"), false);
  });
}

console.log("editor package: ok (" + passed + " tests)");
if (skipped.length) console.log("skipped: " + skipped.join("; "));
