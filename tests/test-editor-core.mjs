// Проверка выделенного ядра редактора без браузера.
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
  "site/assets/editor/core/check.js",
  "site/assets/editor/core/zip.js",
  "site/assets/editor/core/legacy.js",
  "site/assets/editor/core/package.js",
  "site/assets/editor/core/history.js",
  "site/assets/editor/core/journal.js"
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
// Этот набор проверяет русские шаблонные названия; рабочий язык по умолчанию — английский.
NS.i18n.setLang("ru");
const M = NS.model;
const T = NS.templates;
const V = NS.check;
const H = NS.history;
const J = NS.journal;
const Z = NS.zip;
const P = NS.package;

const p = M.createProject({ template: "blank" });
assert.equal(p.title, "Новый проект");
assert.equal(H.canUndo(p), false);

const categorySheet = M.createBiographySheet("Проверка категории");
assert.equal(categorySheet.bio.category, "");
for (const category of M.BIO_CATEGORIES) {
  assert.equal(M.normalizeBio({ category }).category, category);
}
assert.equal(M.normalizeBio({ category: "unknown" }).category, "");
assert.equal(M.normalizeBio({ role: "Роль без категории" }).category, "");

const storageProject = M.createProject({ template: "blank" });
const storageSection = M.addStorageSection(storageProject, "participants");
assert.equal(storageSection.kind, "storage");
assert.equal(storageSection.storageKind, "participants");
assert.equal(storageSection.title, "Участники");
assert.equal(M.sectionConfig(storageSection).canSheets, true);
assert.equal(M.sectionConfig(storageSection).icon, "participants");
const storageBio = M.addBiographySheet(storageProject, storageSection.id, "Проверочный участник");
storageBio.bio.category = "witness";
const normalizedStorage = M.normalizeProject(JSON.parse(JSON.stringify(storageProject)));
const normalizedStorageSection = normalizedStorage.nodes.find((node) => node.id === storageSection.id);
assert.equal(normalizedStorageSection.kind, "storage");
assert.equal(normalizedStorageSection.storageKind, "participants");
assert.equal(normalizedStorageSection.children.length, 1);
assert.equal(normalizedStorageSection.children[0].bio.category, "witness");

const idProject = M.createProject({ template: "blank" });
const idStorage = M.addStorageSection(idProject, "participants");
const idBioOne = M.addBiographySheet(idProject, idStorage.id, "Первый участник");
const idBioTwo = M.addBiographySheet(idProject, idStorage.id, "Второй участник");
const idCard = M.addCardSheet(idProject, idStorage.id, "Третий участник");
assert.equal(idBioOne.bio.idCode, "0001");
assert.equal(idBioTwo.bio.idCode, "0002");
assert.equal(idCard.kind, "card");
assert.equal(idCard.card.idCode, "0003");
idCard.card.birthYear = "1924";
idCard.card.firstInterrogationDate = "1959-03-10";
idCard.card.status = "свидетель";
idCard.card.position = "заместитель главного механика ВИЗа";
idCard.card.role = "член маршрутной комиссии; начальник объединённого штаба поисковых групп";
idCard.card.category = "witness";
const normalizedIdProject = M.normalizeProject(JSON.parse(JSON.stringify(idProject)));
const normalizedCard = normalizedIdProject.nodes.find((node) => node.id === idStorage.id).children.find((sheet) => sheet.id === idCard.id);
assert.equal(normalizedCard.kind, "card");
assert.equal(normalizedCard.card.idCode, "0003");
assert.equal(normalizedCard.card.category, "witness");
assert.equal(normalizedCard.card.birthYear, "1924");
assert.equal(normalizedCard.card.firstInterrogationDate, "1959-03-10");
assert.equal("age" in normalizedCard.card, false);
assert.equal(normalizedCard.card.status, "Свидетель");
assert.equal(normalizedCard.card.position, "Заместитель главного механика ВИЗа");
assert.equal(normalizedCard.card.role, "Член маршрутной комиссии; Начальник объединённого штаба поисковых групп");
assert.deepEqual(JSON.parse(JSON.stringify(M.cardAge(normalizedCard.card))), { min: 34, max: 35, exact: false });
assert.equal(M.normalizeParticipantId("7"), "0007");
assert.equal(M.normalizeParticipantId("0011"), "0011");
assert.equal(M.normalizeParticipantId("12345"), "");
assert.equal(M.normalizeParticipantYear("1924"), "1924");
assert.equal(M.normalizeParticipantYear("1924 г.р."), "1924");
assert.equal(M.normalizeParticipantYear("24"), "");
assert.equal(M.normalizeParticipantDate("10 марта 1959"), "1959-03-10");
assert.equal(M.normalizeParticipantDate("1959"), "");
assert.equal(M.capitalizeParticipantText("первая строка\nвторая строка; третья"), "Первая строка\nВторая строка; Третья");

// ID участников не переиспользуются даже после удаления последней карточки.
const seqProject = M.createProject({ template: "blank" });
const seqSection = M.addStorageSection(seqProject, "participants");
const seqFirst = M.addBiographySheet(seqProject, seqSection.id, "Первый");
const seqSecond = M.addCardSheet(seqProject, seqSection.id, "Второй");
assert.equal(seqFirst.bio.idCode, "0001");
assert.equal(seqSecond.card.idCode, "0002");
seqSection.children = seqSection.children.filter((sheet) => sheet.id !== seqSecond.id);
const seqThird = M.addCardSheet(seqProject, seqSection.id, "Третий");
assert.equal(seqThird.card.idCode, "0003");
const seqNormalized = M.normalizeProject(JSON.parse(JSON.stringify(seqProject)));
assert.equal(seqNormalized.participantSeq, 3);
const seqNormalizedSection = seqNormalized.nodes.find((node) => node.id === seqSection.id);
seqNormalizedSection.children = seqNormalizedSection.children.filter((sheet) => sheet.id !== seqThird.id);
const seqFourth = M.addCardSheet(seqNormalized, seqNormalizedSection.id, "Четвёртый");
assert.equal(seqFourth.card.idCode, "0004");

// Переводы карточек: новый bucket card сохраняется нормализацией и проверяется.
const cardTrProject = M.createProject({ template: "blank", originLang: "ru" });
const cardTrSection = M.addStorageSection(cardTrProject, "participants");
const cardTrSheet = M.addCardSheet(cardTrProject, cardTrSection.id, "Карточка с переводом");
cardTrSheet.card.status = "Свидетель";
cardTrSheet.card.position = "Должность";
cardTrSheet.card.role = "Роль в деле";
const cardTrBefore = V.check(cardTrProject);
assert.ok(cardTrBefore.blocking.some((item) => item.code === "translationMissing" &&
  item.message.includes("Статус в деле") && item.message.includes("Должность") && item.message.includes("Роль")));
const cardTrNormalized = M.normalizeProject(JSON.parse(JSON.stringify({
  ...cardTrProject,
  nodes: cardTrProject.nodes.map((node) => node.id === cardTrSection.id ? {
    ...node,
    children: node.children.map((sheet) => sheet.id === cardTrSheet.id ? {
      ...sheet,
      translations: { en: { title: "Card with translation", card: {
        status: "Witness", position: "Position", role: "Role in the case"
      } } }
    } : sheet)
  } : node)
})));
const cardTrNormalizedSheet = cardTrNormalized.nodes.find((node) => node.id === cardTrSection.id)
  .children.find((sheet) => sheet.id === cardTrSheet.id);
assert.equal(cardTrNormalizedSheet.translations.en.card.status, "Witness");
assert.equal(cardTrNormalizedSheet.translations.en.card.position, "Position");
assert.equal(cardTrNormalizedSheet.translations.en.card.role, "Role in the case");
const cardTrAfter = V.check(cardTrNormalized);
assert.equal(cardTrAfter.blocking.some((item) => item.code === "translationMissing" &&
  item.message.includes("English") && item.message.includes("Статус в деле")), false);

const exactCard = M.normalizeCard({
  idCode: "0012", birthDate: "1924-03-11", firstInterrogationDate: "1959-03-10",
  status: "свидетель", role: "член комиссии"
});
assert.equal(exactCard.birthYear, "1924");
assert.deepEqual(JSON.parse(JSON.stringify(M.cardAge(exactCard))), { min: 34, max: 34, exact: true });
assert.equal(M.cardAge({ birthYear: "1924", firstInterrogationDate: "1959-03-10" }).min, 34);
assert.equal(M.cardAge({ birthDate: "1924-03-11", firstInterrogationDate: "1958-03-10" }).max, 33);
assert.equal(M.cardAge({ birthDate: "1924-03-11", firstInterrogationDate: "1923-03-10" }), null);
assert.equal(M.cardAge({ birthDate: "1924-03-11" }), null);
const legacyCard = M.normalizeCard({ idCode: "0013", age: "34–35 лет (1924 г.р.)", birthDate: "1924" });
assert.equal(legacyCard.birthYear, "1924");
assert.equal("age" in legacyCard, false);

const ageBio = M.normalizeBio({ birthDate: "1937-07-19", deathDate: "2013-04-27" });
assert.deepEqual(JSON.parse(JSON.stringify(M.biographyAgeAtDeath(ageBio))), { min: 75, max: 75, exact: true });
assert.equal(M.biographyAgeAtDeath({ birthDate: "1937-07-19" }), null);
assert.equal(M.biographyAgeAtDeath({ birthDate: "1899", deathDate: "1959-02-02" }).min, 59);

const duplicateProject = M.createProject({ template: "blank" });
const duplicateSection = M.addStorageSection(duplicateProject, "participants");
const duplicateOne = M.addBiographySheet(duplicateProject, duplicateSection.id, "Первый");
const duplicateTwo = M.addCardSheet(duplicateProject, duplicateSection.id, "Второй");
duplicateTwo.card.idCode = duplicateOne.bio.idCode;
const duplicateCheck = V.check(duplicateProject);
assert.ok(duplicateCheck.warnings.some((item) => item.code === "participantIdDuplicate"));
const missingIdProject = M.createProject({ template: "blank" });
const missingIdSection = M.addStorageSection(missingIdProject, "participants");
const missingIdCard = M.createCardSheet("Без ID");
missingIdSection.children = [missingIdCard];
const missingIdCheck = V.check(missingIdProject);
assert.ok(missingIdCheck.warnings.some((item) => item.code === "participantIdMissing"));

const legacyKindsProject = M.normalizeProject({
  id: "prj_legacy_kinds",
  nodes: [
    { type: "section", kind: "photo", title: "Фото", files: [] },
    { type: "section", kind: "tray", title: "Лоток", files: [] },
    { type: "section", kind: "book", title: "Моя папка", children: [] }
  ]
});
assert.equal(legacyKindsProject.nodes[0].kind, "storage");
assert.equal(legacyKindsProject.nodes[0].storageKind, "photo");
assert.equal(legacyKindsProject.nodes[0].title, "Фотоматериалы");
assert.equal(legacyKindsProject.nodes[1].storageKind, "tray");
assert.equal(legacyKindsProject.nodes[2].kind, "book");
assert.equal(legacyKindsProject.nodes[2].title, "Моя папка");

const orderProject = M.createProject({ template: "blank" });
const orderBookA = M.addSection(orderProject, "book", "Папка A");
const orderBookB = M.addSection(orderProject, "book", "Папка B");
for (const kind of ["tray", "scans", "documents", "audio", "video", "photo"]) {
  M.addStorageSection(orderProject, kind);
}
const orderParticipants = M.addStorageSection(orderProject, "participants");
assert.deepEqual(
  Array.from(M.orderedSectionsForDisplay(orderProject), (section) => section.title),
  ["Участники", "Папка A", "Папка B", "Фотоматериалы", "Видеоматериалы", "Аудиоматериалы", "Документы", "Сканы документов", "Лоток"]
);
assert.equal(orderProject.nodes.find((node) => node.id === orderParticipants.id).storageKind, "participants");
assert.ok(orderBookA && orderBookB);

H.record(p, "project:title");
p.title = "Первый";
H.record(p, "project:title");
p.title = "Второй";
assert.equal(H.count(p).undo, 1);
assert.equal(H.count(p).redo, 0);

H.record(p, "project:title:other");
p.title = "Третий";
assert.equal(H.count(p).undo, 2);
assert.equal(H.count(p).redo, 0);

assert.equal(H.apply(p, "undo"), true);
assert.equal(p.title, "Второй");
assert.equal(H.canRedo(p), true);
H.apply(p, "redo");
assert.equal(p.title, "Третий");

H.record(p, null);
p.title = "Новый";
H.apply(p, "undo");
H.record(p, null);
assert.equal(p.title, "Третий");
H.record(p, null);
assert.equal(H.canRedo(p), false);

const limited = M.createProject({ template: "blank" });
for (let i = 0; i < 65; i++) {
  H.record(limited, null);
  limited.title = "Шаг " + i;
}
assert.equal(H.count(limited).undo, H.LIMIT);

const timed = M.createProject({ template: "blank" });
H.record(timed, "sheet:1:text");
timed.title = "А";
H.record(timed, "sheet:1:text");
timed.title = "АБ";
assert.equal(H.count(timed).undo, 1);
H.record(timed, "sheet:1:text:other");
assert.equal(H.count(timed).undo, 2);

H.forget(timed.id);
assert.equal(H.canUndo(timed), false);

const logged = M.createProject({ template: "case" });
for (let i = 0; i < J.LIMIT + 3; i++) {
  J.add(logged, "admin", "действие " + i, "деталь");
}
const entries = J.entries(logged);
assert.equal(entries.length, J.LIMIT);
assert.equal(entries[0].action, "действие 3");
assert.equal(entries[entries.length - 1].action, "действие 502");
assert.equal(entries[0].who, "admin");

const specialOrder = M.createProject({ template: "blank" });
M.addSpecial(specialOrder, "general");
M.addSpecial(specialOrder, "author");
assert.deepEqual(
  Array.from(specialOrder.nodes, (node) => node.type === "special" ? node.kind : node.type),
  ["author", "general"]
);
const fakeOrder = M.createProject({ template: "blank" });
fakeOrder.nodes = [M.createSpecial("general"), M.createSpecial("author"), M.createSheet("Лист")];
assert.deepEqual(
  Array.from(M.normalizeProject(fakeOrder).nodes, (node) => node.type === "special" ? node.kind : node.type),
  ["author", "general", "sheet"]
);

const caseProject = M.createProject({ template: "case" });
T.apply(caseProject, "case");
assert.deepEqual(
  Array.from(caseProject.nodes, (node) => node.type === "section" ? node.title : node.kind),
  ["author", "general", "Книга 1", "Фотоматериалы", "Аудиоматериалы", "Видеоматериалы", "Документы"]
);
const caseBook = caseProject.nodes.find((node) => node.type === "section" && node.kind === "book");
assert.equal(caseBook.children.length, 1);
assert.equal(caseBook.children[0].title, "Лист 1");
T.apply(caseProject, "case");
assert.equal(caseProject.nodes.length, 7);
const blankProject = M.createProject({ template: "blank" });
T.apply(blankProject, "blank");
assert.equal(blankProject.nodes.length, 0);
const traySection = M.ensureSection(blankProject, "tray");
assert.equal(traySection.kind, "storage");
assert.equal(traySection.storageKind, "tray");
assert.equal(traySection.title, "Лоток");
assert.equal(M.ensureSection(blankProject, "tray"), traySection);
assert.equal(blankProject.nodes.length, 1);

const deletionProject = M.createProject({ template: "case" });
T.apply(deletionProject, "case");
const deletionPhoto = deletionProject.nodes.find((node) => node.type === "section" && M.sectionConfig(node).id === "photo");
deletionPhoto.files.push(
  { id: "delete_1", name: "1.jpg", mime: "image/jpeg", size: 1 },
  { id: "delete_2", name: "2.jpg", mime: "image/jpeg", size: 1 }
);
const deletionSheet = M.addSheet(deletionProject, null, "С фото");
const deletionBlock = M.createImageBlock();
deletionBlock.layout = "pair";
deletionBlock.items = [
  { fileId: "delete_1", caption: "" },
  { fileId: "delete_2", caption: "" }
];
deletionSheet.blocks.push(deletionBlock);
deletionSheet.translations = { en: { title: "With photo", captions: {
  [deletionBlock.id + ":0"]: "First photo caption",
  [deletionBlock.id + ":1"]: "Second photo caption"
} } };
const deleted = M.removeFile(deletionProject, "delete_1");
assert.equal(deleted.file.id, "delete_1");
assert.equal(deletionPhoto.files.length, 1);
assert.equal(deletionBlock.items.length, 1);
assert.equal(deletionBlock.items[0].fileId, "delete_2");
assert.equal(deletionBlock.layout, "single");
assert.equal(deletionSheet.translations.en.captions[deletionBlock.id + ":0"], "Second photo caption");
assert.equal(deletionSheet.translations.en.captions[deletionBlock.id + ":1"], undefined);

const removalProject = M.createProject({ template: "case" });
T.apply(removalProject, "case");
const removalFolder = M.addSection(removalProject, "book", "Удаляемая папка");
const removalSheet = M.addSheet(removalProject, removalFolder.id, "Удаляемый лист");
const removalProtocol = M.addProtocolSheet(removalProject, removalFolder.id, "Удаляемый протокол");
const removalRootSheet = M.addSheet(removalProject, null, "Корневой лист");
const removedSheet = M.removeNode(removalProject, removalSheet.id);
assert.equal(removedSheet.parent, removalFolder);
assert.equal(M.findNode(removalProject, removalSheet.id), null);
assert.equal(removalFolder.children.includes(removalSheet), false);
assert.equal(removalFolder.children.includes(removalProtocol), true);
const removedFolder = M.removeNode(removalProject, removalFolder.id);
assert.equal(removedFolder.root, true);
assert.equal(M.findNode(removalProject, removalProtocol.id), null);
assert.ok(M.findNode(removalProject, removalRootSheet.id));
assert.equal(M.removeNode(removalProject, "missing_node"), null);

const emptyReport = V.check(blankProject);
assert.equal(emptyReport.blocking.some((item) => item.code === "noGeneral"), true);
assert.equal(emptyReport.warnings.some((item) => item.code === "noAuthor"), true);
assert.equal(emptyReport.warnings.some((item) => item.code === "noPhotos"), true);
assert.equal(emptyReport.warnings.some((item) => item.code === "noSheets"), true);

const emptyCaseProject = M.createProject({ template: "case" });
T.apply(emptyCaseProject, "case");
const emptyCaseReport = V.check(emptyCaseProject);
assert.equal(emptyCaseReport.blocking.some((item) => item.code === "noPlace"), true);
assert.equal(M.findSpecial(emptyCaseProject, "general").data.lat, null);
assert.equal(M.findSpecial(emptyCaseProject, "general").data.lon, null);

const filledProject = M.createProject({ template: "case", originLang: "ru" });
T.apply(filledProject, "case");
const filledGeneral = M.findSpecial(filledProject, "general");
Object.assign(filledGeneral.data, {
  title: "Заголовок",
  cat: "uap",
  eventDate: "2026-01-01",
  place: "Москва",
  excerpt: "Анонс",
  body: "Текст",
  source: "Источник"
});
const filledAuthor = M.findSpecial(filledProject, "author");
Object.assign(filledAuthor.data, { name: "Автор", email: "author@example.org", consent: true });
const filledBook = filledProject.nodes.find((node) => node.type === "section" && node.kind === "book");
filledBook.children[0].blocks.push(M.createTextBlock("Текст листа"));
const filledPhotoSection = filledProject.nodes.find((node) => node.type === "section" && M.sectionConfig(node).id === "photo");
filledPhotoSection.files.push(
  { id: "photo_1", name: "1.jpg", mime: "image/jpeg", size: 1 },
  { id: "photo_2", name: "2.jpg", mime: "image/jpeg", size: 1 }
);
const beforeTranslations = V.check(filledProject);
assert.equal(beforeTranslations.blocking.some((item) => item.code === "translationMissing"), true);
assert.equal(beforeTranslations.blocking.filter((item) => item.code === "translationMissing").length, 18);
const filledSheet = filledBook.children[0];
for (const lang of M.LANGS.map((item) => item.code).filter((code) => code !== filledProject.originLang)) {
  filledGeneral.translations[lang] = {
    title: "Title " + lang,
    excerpt: "Excerpt " + lang,
    body: "Body " + lang,
    source: "Source " + lang,
    place: "Place " + lang,
    engine: "machine",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
  filledSheet.translations[lang] = {
    title: "Sheet " + lang,
    blocks: { [filledSheet.blocks.find((block) => block.text === "Текст листа").id]: "Sheet text " + lang },
    captions: {},
    links: {},
    engine: "machine",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}
const filledReport = V.check(filledProject);
assert.equal(filledReport.blocking.length, 0);
assert.equal(filledReport.warnings.length, 0);
delete filledSheet.translations.en.blocks[filledSheet.blocks.find((block) => block.text === "Текст листа").id];
const incompleteTranslation = V.check(filledProject);
assert.equal(incompleteTranslation.blocking.some((item) => item.code === "translationMissing" && item.message.includes("English")), true);
filledSheet.translations.en.blocks[filledSheet.blocks.find((block) => block.text === "Текст листа").id] = "Sheet text en";

const zipBytes = Z.makeZip([
  { name: "a.txt", data: new TextEncoder().encode("привет") },
  { name: "b.txt", data: new Uint8Array([1, 2, 3]) }
]);
const zipFiles = await Z.readZip(zipBytes);
assert.equal(new TextDecoder().decode(zipFiles.get("a.txt")), "привет");
assert.deepEqual(Array.from(zipFiles.get("b.txt")), [1, 2, 3]);

const packaged = M.createProject({ template: "case", title: "Пакет" });
const photoSection = M.addStorageSection(packaged, "photo");
assert.equal(photoSection.kind, "storage");
assert.equal(photoSection.storageKind, "photo");
assert.equal(photoSection.title, "Фотоматериалы");
assert.equal(M.createSection("book", "Моя папка").title, "Моя папка");
for (const kind of M.STORAGE_KIND_LIST) {
  const section = M.createSection("storage", "Своё название", kind);
  assert.equal(section.kind, "storage");
  assert.equal(section.storageKind, kind);
  assert.equal(section.title, M.storageKind(kind).label);
}
photoSection.files.push({
  id: "file_original_1",
  name: "a.jpg",
  mime: "image/jpeg",
  size: 3,
  displayId: "file_display_1",
  variants: [
    { id: "file_var_400", mime: "image/webp", size: 2, width: 400, height: 300 },
    { id: "file_display_1", mime: "image/webp", size: 2, width: 800, height: 600 }
  ],
  width: 1,
  height: 1
});
const packageSheet = M.createSheet("Лист");
packageSheet.blocks.push({
  id: "blk_images_1",
  type: "images",
  layout: "single",
  items: [{ fileId: "file_original_1", caption: "Подпись" }]
});
packaged.nodes.push(packageSheet);
const packageProtocol = {
  id: "sht_protocol_test",
  type: "sheet",
  kind: "protocol",
  title: "Допрос свидетеля",
  blocks: [{ id: "blk_protocol_1", type: "text", text: "Текст протокола" }],
  protocol: { pages: [{ id: "pg_protocol_1", scanFileId: "file_original_1", blockId: "blk_protocol_1", scanWidth: 100, scanHeight: 100 }] }
};
packaged.nodes.push(packageProtocol);
const packageFiles = [
  { id: "file_original_1", name: "a.jpg", mime: "image/jpeg", data: new Uint8Array([1, 2, 3]) },
  { id: "file_display_1", name: "a.webp", mime: "image/webp", data: new Uint8Array([4, 5]) },
  { id: "file_var_400", name: "a-400.webp", mime: "image/webp", data: new Uint8Array([6, 7]) }
];
const packageBytes = P.packProject(packaged, packageFiles);
const unpacked = await P.unpackProject(packageBytes);
assert.equal(unpacked.project.title, "Пакет");
assert.equal(unpacked.files.length, 3);
assert.equal(unpacked.files.find((file) => file.id === "file_original_1").data.length, 3);
assert.equal(unpacked.project.nodes.find((node) => node.type === "section").files[0].displayId, "file_display_1");
assert.equal(unpacked.project.nodes.find((node) => node.type === "section").files[0].variants.length, 2);
assert.equal(
  unpacked.project.nodes.find((node) => node.type === "sheet").blocks.find((block) => block.type === "images").items[0].fileId,
  "file_original_1"
);
assert.equal(
  unpacked.project.nodes.find((node) => node.id === "sht_protocol_test").protocol.pages[0].scanFileId,
  "file_original_1"
);

P.remapFileIds(unpacked.project, {
  file_original_1: "file_new_1",
  file_display_1: "file_new_2",
  file_var_400: "file_new_3"
});
const remappedSection = unpacked.project.nodes.find((node) => node.type === "section");
assert.equal(remappedSection.files[0].id, "file_new_1");
assert.equal(remappedSection.files[0].displayId, "file_new_2");
assert.equal(remappedSection.files[0].variants[0].id, "file_new_3");
assert.equal(
  unpacked.project.nodes.find((node) => node.type === "sheet").blocks.find((block) => block.type === "images").items[0].fileId,
  "file_new_1"
);
assert.equal(
  unpacked.project.nodes.find((node) => node.id === "sht_protocol_test").protocol.pages[0].scanFileId,
  "file_new_1"
);

const enc = (value) => new TextEncoder().encode(value);
const legacyZip = Z.makeZip([
  {
    name: "case.json",
    data: enc(JSON.stringify({
      version: "1.0",
      no: "UNK-2026-001",
      cat: "urban",
      level: 3,
      eventDate: "2026-01-02",
      place: "Москва",
      lat: 55.75,
      lon: 37.62,
      originLang: "ru",
      consequences: "Последствия",
      source: "Источник",
      author: { name: "Автор", email: "author@example.org", phone: "", consent: true },
      sections: [{ title: "Книга 1", sheets: [{ title: "Лист 1", text: "Текст листа", date: "2026-01-02", place: "Москва" }] }],
      media: [
        { kind: "photo", src: "media/photo.jpg", caption: "Фото из дела" },
        { kind: "document", src: "media/doc.pdf" }
      ]
    }))
  },
  { name: "texts/ru.json", data: enc(JSON.stringify({ title: "Старое дело", excerpt: "Анонс", body: ["Абзац 1", "Абзац 2"] })) },
  { name: "media/photo.jpg", data: new Uint8Array([1, 2, 3]) },
  { name: "media/doc.pdf", data: new Uint8Array([4, 5]) }
]);
const legacyPackage = await P.unpackProject(legacyZip);
assert.equal(legacyPackage.project.title, "Старое дело");
assert.equal(legacyPackage.project.template, "case");
assert.equal(legacyPackage.project.nodes[0].kind, "author");
assert.equal(legacyPackage.project.nodes[1].kind, "general");
assert.equal(legacyPackage.project.nodes[1].data.excerpt, "Анонс");
assert.equal(legacyPackage.project.nodes[1].data.body, "Абзац 1\n\nАбзац 2");
assert.equal(legacyPackage.project.nodes[1].data.lat, 55.75);
const legacyBook = legacyPackage.project.nodes.find((node) => node.type === "section" && node.kind === "book");
assert.equal(legacyBook.children[0].blocks[1].text, "Текст листа");
assert.equal(legacyBook.children[0].blocks[0].text.includes("Дата: 2026-01-02"), true);
assert.equal(legacyPackage.files.length, 2);
const legacyPhotoSection = legacyPackage.project.nodes.find((node) => node.type === "section" && M.sectionConfig(node).id === "photo");
assert.equal(legacyPhotoSection.files[0].name, "Фото из дела");
const badLegacyZip = Z.makeZip([{ name: "case.json", data: enc("{}") }]);
await assert.rejects(P.unpackProject(badLegacyZip), (err) => err.code === "badLegacy");

const exportedLegacyEntries = NS.legacy.toEntries(legacyPackage.project, legacyPackage.files);
const exportedLegacyMap = new Map(exportedLegacyEntries.map((entry) => [entry.name, entry.data]));
const exportedCase = JSON.parse(new TextDecoder().decode(exportedLegacyMap.get("case.json")));
const exportedText = JSON.parse(new TextDecoder().decode(exportedLegacyMap.get("texts/ru.json")));
assert.equal(exportedCase.author.name, "Автор");
assert.equal(exportedCase.media.length, 2);
assert.equal(exportedLegacyMap.has(exportedCase.media[0].src), true);
assert.equal(exportedCase.sections[0].title, "Книга 1");
assert.equal(exportedText.title, "Старое дело");
assert.equal(exportedText.excerpt, "Анонс");
assert.equal(exportedText.body[1], "Абзац 2");
const exportedLegacyZip = Z.makeZip(exportedLegacyEntries);
const reimportedLegacy = await P.unpackProject(exportedLegacyZip);
assert.equal(reimportedLegacy.project.title, "Старое дело");
assert.equal(reimportedLegacy.files.length, 2);
assert.equal(reimportedLegacy.project.nodes.filter((node) => node.type === "section").length >= 3, true);

function memoryPackageStorage() {
  const projects = new Map();
  const files = new Map();
  let seq = 0;
  return {
    projects,
    files,
    async create(project) {
      const now = "2026-12-29T00:00:00.000Z";
      const created = { ...project, rev: 1, createdAt: now, updatedAt: now };
      projects.set(created.id, created);
      return created;
    },
    async save(project) {
      const now = "2026-12-29T00:00:00.000Z";
      const old = projects.get(project.id);
      const saved = { ...project, rev: (old ? old.rev : 0) + 1, createdAt: (old && old.createdAt) || project.createdAt || now, updatedAt: now };
      projects.set(saved.id, saved);
      return saved;
    },
    async putFile(projectId, blob, name, mime, preferredId) {
      const id = preferredId || ("file_test_" + (++seq));
      const saved = { id, projectId, name, mime, size: blob.size };
      files.set(id, saved);
      return saved;
    }
  };
}

const copiedStorage = memoryPackageStorage();
const copied = await P.importProject(packageBytes, copiedStorage);
assert.notEqual(copied.id, packaged.id);
assert.equal(copied.rev, 2);
assert.equal(copiedStorage.projects.size, 1);
const copiedScanId = copied.nodes.find((node) => node.id === "sht_protocol_test").protocol.pages[0].scanFileId;
assert.ok(copiedScanId && copiedScanId !== "file_original_1");
assert.equal(copiedStorage.files.has(copiedScanId), true);

const replaceStorage = memoryPackageStorage();
const existingProject = M.normalizeProject((await P.unpackProject(packageBytes)).project);
existingProject.rev = 5;
existingProject.createdAt = "2026-12-28T00:00:00.000Z";
replaceStorage.projects.set(existingProject.id, existingProject);
for (const file of unpacked.files) {
  replaceStorage.files.set(file.id, { id: file.id, projectId: existingProject.id, name: file.name, mime: file.mime, size: file.data.length });
}
const inPlace = await P.importUnpackedProject(await P.unpackProject(packageBytes), replaceStorage, {
  projectId: existingProject.id,
  rev: existingProject.rev,
  createdAt: existingProject.createdAt,
  preserveFileIds: true
});
assert.equal(inPlace.id, existingProject.id);
assert.equal(inPlace.rev, existingProject.rev + 1);
assert.equal(replaceStorage.projects.size, 1);
assert.deepEqual([...replaceStorage.files.keys()].sort(), ["file_display_1", "file_original_1", "file_var_400"]);
assert.equal(
  inPlace.nodes.find((node) => node.id === "sht_protocol_test").protocol.pages[0].scanFileId,
  "file_original_1"
);

// Версия редактора и лист «Протокол».
assert.equal(M.EDITOR_VERSION, "1.4.1");
const versionedProject = M.createProject({ template: "blank" });
assert.equal(versionedProject.minEditorVersion, "1.4.1");
assert.equal(M.isProjectVersionLocked(versionedProject), false);
const olderProject = M.normalizeProject({ title: "Старый", template: "blank", nodes: [] });
assert.equal(olderProject.minEditorVersion, "1.0.0");
assert.equal(M.stampProjectVersion(olderProject), true);
assert.equal(olderProject.minEditorVersion, "1.4.1");
assert.equal(M.stampProjectVersion(olderProject), false);
const futureProject = M.normalizeProject({ title: "Будущий", template: "blank", minEditorVersion: "1.5.0", nodes: [] });
assert.equal(M.isProjectVersionLocked(futureProject), true);
assert.equal(M.stampProjectVersion(futureProject), false);
assert.equal(futureProject.minEditorVersion, "1.5.0");

const protocolProject = M.createProject({ template: "blank" });
const protocolSheet = M.addProtocolSheet(protocolProject, null, "Протокол теста");
assert.equal(protocolSheet.kind, "protocol");
assert.equal(M.protocolPages(protocolSheet).length, 1);
const firstProtocolPage = M.protocolPages(protocolSheet)[0];
firstProtocolPage.scanFileId = "file_scan_1";
firstProtocolPage.scanWidth = 1200;
firstProtocolPage.scanHeight = 1891;
M.protocolPageTextBlock(protocolSheet, firstProtocolPage).text = "Текст протокола";
M.createProtocolPage(protocolSheet, "file_scan_2", 1200, 1891);
assert.equal(M.protocolPages(protocolSheet).length, 2);
assert.equal(protocolSheet.blocks.length, 2);
const scansSection = M.ensureScanSection(protocolProject);
assert.equal(scansSection.kind, "storage");
assert.equal(scansSection.storageKind, "scans");
assert.equal(scansSection.title, "Сканы документов");
assert.equal(M.ensureScanSection(protocolProject).id, scansSection.id);
const normalizedProtocolProject = M.normalizeProject(JSON.parse(JSON.stringify(protocolProject)));
const normalizedProtocolSheet = normalizedProtocolProject.nodes.find((node) => node.kind === "protocol");
assert.equal(normalizedProtocolSheet.protocol.pages.length, 2);
assert.equal(normalizedProtocolSheet.protocol.pages[0].scanFileId, "file_scan_1");
assert.equal(M.protocolPageTextBlock(normalizedProtocolSheet, normalizedProtocolSheet.protocol.pages[0]).text, "Текст протокола");
assert.equal(normalizedProtocolProject.nodes.some((node) => node.type === "section" && M.sectionConfig(node).id === "scans"), true);
const protocolCheck = V.check(protocolProject);
assert.equal(protocolCheck.warnings.some((issue) => issue.code === "protocolNoText"), true);
const missingProtocolPage = M.createMissingProtocolPage(protocolSheet, "Оборот л. 42", 1200, 1808);
protocolSheet.protocol.pages.splice(1, 0, protocolSheet.protocol.pages.pop());
assert.equal(M.protocolPageMissing(missingProtocolPage), true);
assert.equal(missingProtocolPage.missingLabel, "Оборот л. 42");
assert.equal(missingProtocolPage.blockId, undefined);
assert.equal(protocolSheet.blocks.length, 2);
const normalizedMissingProject = M.normalizeProject(JSON.parse(JSON.stringify(protocolProject)));
const normalizedMissingSheet = normalizedMissingProject.nodes.find((node) => node.kind === "protocol");
assert.equal(normalizedMissingSheet.protocol.pages.length, 3);
assert.equal(M.protocolPageMissing(normalizedMissingSheet.protocol.pages[1]), true);
assert.equal(normalizedMissingSheet.protocol.pages[1].missingLabel, "Оборот л. 42");
assert.equal(M.protocolPageMissing(normalizedMissingSheet.protocol.pages[0]), false);
const missingPageCheck = V.check(protocolProject);
assert.equal(missingPageCheck.warnings.some((issue) => issue.code === "protocolPageMissing"), true);
const emptyProtocol = M.addProtocolSheet(protocolProject, null, "Пустой протокол");
const removedProtocolPage = M.removeProtocolPage(emptyProtocol, M.protocolPages(emptyProtocol)[0].id);
assert.ok(removedProtocolPage);
assert.equal(M.protocolPages(emptyProtocol).length, 0);

// Библиотека бланков и страница-форма протокола.
const F = NS.forms;
const formTemplate = F.get("witness-protocol-1959-v1");
assert.ok(formTemplate);
assert.equal(F.list().length, 9);
const departmentFormTemplate = F.get("witness-protocol-prosecutor-department-1959-v1");
assert.ok(departmentFormTemplate);
assert.equal(departmentFormTemplate.version, 1);
assert.equal(F.fieldIds(departmentFormTemplate).length, 30);
for (const lang of ["ru", "en"]) {
  const html = F.htmlFor(departmentFormTemplate, lang);
  for (const fieldId of F.fieldIds(departmentFormTemplate)) {
    const found = html.match(new RegExp('data-form-field="' + fieldId + '"', "g")) || [];
    assert.equal(found.length, 1);
  }
  if (lang === "ru") {
    assert.ok(html.includes('<span class="pf-print">Прокурор следственного отдела</span>'));
    assert.ok(!html.includes('<span class="pf-print">Следователь</span>'));
  } else {
    assert.ok(html.includes('<span class="pf-print">Prosecutor, Investigation Department</span>'));
  }
}
const prosecutorFormTemplate = F.get("witness-protocol-prosecutor-1959-v1");
assert.ok(prosecutorFormTemplate);
assert.equal(prosecutorFormTemplate.version, 1);
assert.equal(F.fieldIds(prosecutorFormTemplate).length, 29);
for (const lang of ["ru", "en"]) {
  const html = F.htmlFor(prosecutorFormTemplate, lang);
  for (const fieldId of F.fieldIds(prosecutorFormTemplate)) {
    const found = html.match(new RegExp('data-form-field="' + fieldId + '"', "g")) || [];
    assert.equal(found.length, 1);
  }
  if (lang === "ru") {
    assert.ok(html.includes('<span class="pf-print">Прокурор</span>'));
    assert.ok(!html.includes('<span class="pf-print">Следователь</span>'));
    assert.ok(!html.includes('<span class="pf-print">Прокуратуры</span>'));
  } else {
    assert.ok(html.includes('<span class="pf-print">Prosecutor</span>'));
    assert.ok(!html.includes('<span class="pf-print">Investigator,</span>'));
    assert.ok(!html.includes('Prosecutor’s Office'));
  }
}
const flexibleFormTemplate = F.get("witness-protocol-1959-flex-v1");
assert.ok(flexibleFormTemplate);
assert.equal(F.fieldIds(flexibleFormTemplate).length, 27);
for (const lang of ["ru", "en"]) {
  const html = F.htmlFor(flexibleFormTemplate, lang);
  for (const fieldId of F.fieldIds(flexibleFormTemplate)) {
    const found = html.match(new RegExp('data-form-field="' + fieldId + '"', "g")) || [];
    assert.equal(found.length, 1);
  }
  assert.ok(html.includes('data-form-field="officialLine"'));
  assert.ok(html.includes('data-form-field="officialLine2"'));
  assert.ok(!html.includes("prosecutorCity"));
  assert.ok(!html.includes("prosecutorRank"));
  assert.ok(!html.includes("prosecutorName"));
  assert.ok(!html.includes("interrogationOffice"));
}
const continuationLeadTemplate = F.get("witness-continuation-1959-v1");
const continuationBlankTemplate = F.get("witness-continuation-blank-1959-v1");
assert.ok(continuationLeadTemplate);
assert.ok(continuationBlankTemplate);
for (const template of [continuationLeadTemplate, continuationBlankTemplate]) {
  assert.equal(template.version, 1);
  assert.equal(F.fieldIds(template).join(","), "testimony");
  const testimonyField = F.fieldFor(template, "testimony");
  assert.equal(testimonyField.auto, true);
  assert.equal(testimonyField.multiline, true);
  for (const lang of ["ru", "en"]) {
    const html = F.htmlFor(template, lang);
    const found = html.match(/data-form-field="testimony"/g) || [];
    assert.equal(found.length, 1);
    assert.ok(html.includes("pf-continuation__ink"));
    if (template === continuationLeadTemplate) {
      assert.ok(html.includes(lang === "ru" ? "Свидетель показал:" : "The witness testified:"));
    } else {
      assert.ok(!html.includes("Свидетель показал:"));
      assert.ok(!html.includes("The witness testified:"));
    }
  }
}
const formFieldIds = F.fieldIds(formTemplate);
assert.equal(formFieldIds.length, 29);
for (const lang of ["ru", "en"]) {
  const html = F.htmlFor(formTemplate, lang);
  for (const fieldId of formFieldIds) {
    const found = html.match(new RegExp('data-form-field="' + fieldId + '"', "g")) || [];
    assert.equal(found.length, 1);
  }
}
assert.equal(F.fieldLabelFor(formTemplate, "fio", "ru"), "1. Фамилия, имя и отчество");
assert.equal(F.fieldFor(formTemplate, "fio").auto, false);
assert.equal(F.fieldFor(formTemplate, "nationality").auto, true);
assert.equal(F.fieldFor(formTemplate, "crossedRole"), null);
assert.equal(formTemplate.version, 3);
for (const lang of ["ru", "en"]) {
  const html = F.htmlFor(formTemplate, lang);
  assert.ok(!html.includes("crossedRole"));
  if (lang === "ru") {
    assert.ok(html.includes('<span class="pf-print">Следователь</span>'));
    assert.ok(!html.includes("Прокурор"));
  } else {
    assert.ok(html.includes('<span class="pf-print">Investigator,</span>'));
  }
  assert.ok(html.includes("pf-head__panel"));
  assert.ok(html.includes('pf-field pf-head__rank'));
  assert.ok(html.includes('pf-field pf-head__name'));
  assert.ok(html.includes('data-form-field="punishment"'));
  assert.ok(html.includes('data-form-field="addressLine2"'));
  assert.ok(html.includes('pf-rule--prefix'));
}
const formProject = M.createProject({ template: "blank" });
const formSheet = M.addProtocolSheet(formProject, null, "Форма теста");
const formPage = M.createProtocolFormPage(formSheet, formTemplate, "file_scan_x", 1200, 1834, { fio: "Дряхлых Михаил Тимофеевич" });
assert.equal(formPage.form.templateId, "witness-protocol-1959-v1");
assert.equal(formPage.form.templateVersion, 3);
assert.equal(M.protocolPageFieldBlocks(formSheet, formPage).length, 29);
assert.equal(M.protocolPageFieldBlock(formSheet, formPage, "fio").text, "Дряхлых Михаил Тимофеевич");
assert.equal(M.protocolPageTextBlock(formSheet, formPage), null);
const normalizedFormProject = M.normalizeProject(JSON.parse(JSON.stringify(formProject)));
const normalizedFormSheet = normalizedFormProject.nodes.find((node) => node.kind === "protocol");
const normalizedFormPage = normalizedFormSheet.protocol.pages.find((page) => page.form);
assert.ok(normalizedFormPage);
assert.equal(M.protocolPageFieldBlock(normalizedFormSheet, normalizedFormPage, "fio").text, "Дряхлых Михаил Тимофеевич");

const convertedFormProject = M.createProject({ template: "blank" });
const convertedSheet = M.addProtocolSheet(convertedFormProject, null, "Конвертация");
const convertedPage = M.protocolPages(convertedSheet)[0];
M.protocolPageTextBlock(convertedSheet, convertedPage).text = "Старый текст";
const oldPageBlockId = convertedPage.blockId;
convertedSheet.translations.en = { blocks: { [oldPageBlockId]: "Old text" } };
M.setProtocolPageForm(convertedSheet, convertedPage, formTemplate, { nationality: "русский" });
assert.equal(M.protocolPageForm(convertedPage).templateId, "witness-protocol-1959-v1");
assert.equal(convertedSheet.blocks.length, 29);
assert.equal(convertedSheet.blocks.some((block) => block.id === oldPageBlockId), false);
assert.equal(convertedSheet.translations.en.blocks[oldPageBlockId], undefined);
assert.equal(M.protocolPageFieldBlock(convertedSheet, convertedPage, "nationality").text, "русский");
const removedFormPage = M.removeProtocolPage(convertedSheet, convertedPage.id);
assert.ok(removedFormPage);
assert.equal(convertedSheet.blocks.length, 0);

const continuationProject = M.createProject({ template: "blank" });
const continuationSheet = M.addProtocolSheet(continuationProject, null, "Продолжение теста");
const continuationPage = M.createProtocolFormPage(
  continuationSheet,
  continuationLeadTemplate,
  "file_scan_continuation",
  1200,
  1836,
  { testimony: "Первая строка.\nВторая строка." }
);
assert.equal(continuationPage.form.templateId, "witness-continuation-1959-v1");
assert.equal(continuationPage.form.templateVersion, 1);
assert.equal(M.protocolPageFieldBlocks(continuationSheet, continuationPage).length, 1);
assert.equal(M.protocolPageFieldBlock(continuationSheet, continuationPage, "testimony").text, "Первая строка.\nВторая строка.");
assert.equal(M.protocolPageTextBlock(continuationSheet, continuationPage), null);

NS.i18n.setLang("en");
assert.equal(NS.i18n.t("Нет перевода: "), "No translation: ");
assert.equal(NS.i18n.t("Найдено: {shown} из {total}", { shown: 3, total: 11 }), "Found: 3 of 11");
assert.equal(NS.i18n.t("{age} на {date}", { age: "34–35 years", date: "10.03.1959" }), "34–35 years on 10.03.1959");
assert.throws(
  () => NS.legacy.fromEntries(new Map()),
  (err) => err.code === "badLegacy" && err.message === "The old .unk is not like the UNK thing."
);
const englishLegacy = NS.legacy.fromEntries(new Map([
  ["case.json", enc(JSON.stringify({
    version: "1.0",
    originLang: "ru",
    sections: [{ title: "", sheets: [{ text: "Текст" }] }]
  }))]
]));
assert.equal(englishLegacy.project.title, "Case");
assert.equal(englishLegacy.project.nodes.find((node) => node.type === "section" && node.kind === "book").children[0].title, "Sheet");
const englishExport = NS.legacy.toEntries(englishLegacy.project, []);
const englishCase = JSON.parse(new TextDecoder().decode(new Map(englishExport.map((entry) => [entry.name, entry.data])).get("case.json")));
assert.equal(englishCase.sections[0].title, "Book");
assert.equal(NS.i18n.t("Редактор ещё не готов."), "The editor is not ready yet.");
NS.i18n.setLang("ru");

console.log("editor core: ok");
