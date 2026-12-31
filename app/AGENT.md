# UNK Editor — инструкция для ИИ-агента

Ты — ИИ-агент. Этот комплект позволяет тебе полноценно работать с
локальным редактором проектов UNK: создать дело, наполнить его,
проверить и сохранить готовый `.unk` на компьютер пользователя.

## 1. Что должно быть запущено

Редактор — это локальное веб-приложение. Пользователь (или ты сам, если
умеешь запускать команды) должен открыть `START-EDITOR.cmd`. Это
запускает мост на `http://127.0.0.1:4318` и открывает вкладку редактора
в браузере по одноразовой ссылке авторизации. Пока окно/вкладка редактора
открыта, мост исполняет команды.

Мост защищён случайным токеном, который создаётся при каждом запуске и
хранится только у текущего пользователя:

- Windows: `%LOCALAPPDATA%\UNK\editor-bridge\token`;
- POSIX: `$XDG_RUNTIME_DIR/unk-editor/bridge-token` или
  `~/.local/state/unk-editor/bridge-token`.

CLI и MCP читают этот файл сами, передавать токен в командах не нужно.
Браузер получает HttpOnly-cookie автоматически при открытии через
`START-EDITOR.cmd`. Старая вкладка или закладка на голый
`http://127.0.0.1:4318/` после перезапуска моста не авторизуется —
откройте редактор заново через `START-EDITOR.cmd`.

Во всех примерах ниже используется `node`. Если в папке комплекта есть
`runtime\node.exe` (полный вариант), а `node` в PATH не найден — замени
`node` на `.\runtime\node.exe`. В лёгком варианте используется системный
Node.js 22+.

Проверка соединения:

```powershell
node tools\editor-agent-cli.js status
```

В ответе должно быть `"mode": "offline"` (или `"online"`), `"bridge": "connected"`.
Если мост не отвечает — попроси пользователя открыть `START-EDITOR.cmd`.
Без открытого редактора команды выполнить нельзя.

**Версия проекта.** В каждом проекте есть поле `minEditorVersion` — минимальная
версия редактора, в которой проект создан или в последний раз сохранён в более
новой версии. Текущая версия — `1.4.1`. Если редактор старше требуемой
версии, проект открывается только для чтения; `project.update`, `project.mode`
с `mode: "edit"` и другие изменяющие операции вернут ошибку. Поле не
уменьшается при удалении возможностей и поднимается при сохранении проекта
в более новом редакторе.

## 2. Три способа управления — выбирай доступный

### A. MCP (предпочтительно, если в твоём клиенте есть инструменты `unk-editor`)

После настройки через `CONNECT-AGENT.cmd` тебе доступны 45 инструментов:

- состояние и проект: `editor_status`, `project_list`, `project_open`,
  `project_close`, `project_create`, `project_get`, `project_update`,
  `project_set_mode`, `project_check`, `project_save`, `project_publish`,
  `project_export`, `project_import`;
- интерфейс: `ui_select`, `ui_set_language`;
- дерево: `section_add`, `section_rename`, `section_move`, `section_remove`,
  `sheet_add`, `sheet_rename`, `sheet_move`, `sheet_remove`;
- содержимое: `sheet_set_text`, `sheet_add_link`, `link_update`, `link_remove`,
  `block_add_text`, `block_add_images`,
  `block_add_image`, `block_update`, `block_move`, `block_remove`,
  `block_set_caption`, `special_update`;
- переводы: `sheet_set_translation`, `sheet_translate`,
  `general_set_translation`, `general_translate`;
- файлы: `file_list`, `file_add` (принимает `sectionId` и локальный `path`),
  `file_remove`;
- служебное: `history_undo`, `history_redo`, `editor_call({op,args})`.

Аргументы и описания смотри в `tools/list` своего MCP-клиента. Если
инструмент не описан отдельно, `editor_call` принимает `op` и `args`
любой операции из списка ниже.

Если открыто несколько вкладок редактора, у любого инструмента можно
передать аргумент `editorId`. Без него при двух и более вкладках придёт
ошибка со списком вкладок, и команда не будет выполнена — так агент не
изменит проект не в той вкладке.

### B. CLI (если MCP не настроен, но можешь выполнять команды)

Все команды выполняй из папки комплекта. Если `node` недоступен, а в папке
есть `runtime\node.exe` — используй его:

```powershell
node tools\editor-agent-cli.js status
node tools\editor-agent-cli.js editors
node tools\editor-agent-cli.js --editor ed_... status
node tools\editor-agent-cli.js call project.create @args.json
node tools\editor-agent-cli.js get
node tools\editor-agent-cli.js upload <sectionId> C:\path\to\photo.jpg
node tools\editor-agent-cli.js export "C:\Users\user\Documents\Название.unk"
node tools\editor-agent-cli.js check
```

CLI сама передаёт файлы с диска в редактор (`upload`, `import`) и пишет
готовый `.unk` (`export`). JSON-аргументы передавайте файлом в UTF-8:
создайте `args.json` с текстом
`{"template":"case","title":"Название дела","originLang":"ru"}` и выполните
`call project.create @args.json`. Это работает одинаково в `cmd.exe` и
PowerShell и не ломается на кавычках и кириллице.

Вкладка выбирается параметром `--editor <editorId>` или переменной
`UNK_EDITOR_ID`. Если вкладка одна, она выбирается автоматически. Список
вкладок показывает команда `editors`; без выбора при нескольких вкладках
команда вернёт код 409 и список, ничего не изменив.

### C. HTTP напрямую

```http
GET  http://127.0.0.1:4318/health
POST http://127.0.0.1:4318/api/agent/execute
Content-Type: application/json
Authorization: Bearer <токен из пользовательского файла>
X-Editor-Id: ed_...   (только если открыто несколько вкладок)
{"op":"project.create","args":{"template":"case","title":"Название"},"client":"Имя агента"}
```

`GET /health` публично отдаёт только `{ok,port,editor,editors}` и не
требует токена. Остальные API моста требуют `Authorization: Bearer <токен>`
или браузерную HttpOnly-cookie. Токен берите из файла выше или из
`UNK_EDITOR_TOKEN`; не печатайте его в чат и не передавайте в URL.

Список вкладок: `GET /api/agent/status` с тем же `Authorization`.
Ответ содержит `connections: [{editorId, title, projectId, rev, ...}]`.
Выбрать вкладку можно заголовком `X-Editor-Id` или полем `"editorId"` в
теле запроса. Если вкладок несколько и вкладка не указана, вернётся
`409` с кодом `editorAmbiguous` и списком, без выполнения команды.

Ответ на execute: `{"ok":true,"result":{...}}` или
`{"ok":false,"error":"...","code":"..."}`. Загрузка файлов с диска для
HTTP-агента: `POST /api/agent/stage` с тем же `Authorization`
(тело — бинарные байты, заголовки `X-File-Name`, `X-File-Mime`), из
ответа взять `id` и передать его в `file.add` как `stagedId`.

### D. Лист «Протокол»

В редакторе начиная с 1.1.0 есть вид листа `kind: "protocol"`: один лист —
один документ, внутри `protocol.pages` — страницы-развороты. У каждой страницы
есть `scanFileId` (скан из раздела «Сканы документов») и `blockId` (обычный
текстовый блок из `sheet.blocks`). Слева в интерфейсе показывается скан,
справа — текст или перевод. Текст страниц переводится как обычные текстовые
блоки.

- `sheet.add {kind:"protocol", sectionId?, title?}` создаёт лист-протокол с
  одной пустой страницей.
- `protocol.replacePages {sheetId, pages:[{scanFileId?, scanWidth?, scanHeight?, text?}]}`
  заменяет все страницы протокола. Как минимум одна страница обязательна;
  `scanFileId` должен ссылаться на файл из раздела `scans`. Старые страницы,
  их текстовые блоки и переводы этих блоков удаляются. Ответ содержит `pages`
  с `id` и `blockId` — их используй в `sheet.setTranslation`.
- После заполнения страниц вызови `sheet.setTranslation {sheetId, lang,
  translation:{title, blocks:{blockId:text}}}`. Для языка оригинала перевод не
  нужен; проверка проекта требует остальные девять языков.

Оформление текста страницы: строки, начинающиеся с `# ` и `## `, выводятся
по центру как заголовок и подзаголовок; остальные строки сохраняют переводы
строк и переносятся как обычный текст. Служебные подписи листов («Лист 40»,
«оборот» и т.п.) в текст не добавляй — порядок страниц и сканы уже задают
контекст. В режиме редактирования текст остаётся текстовым полем с этими
маркерами, в чтении и печати заголовки оформляются.

- `[[...]]` — фрагмент печатного текста бланка, `{{...}}` — рукописная или
  заполненная вставка. В чтении и печати они получают разные цвета и начертание;
  сами маркеры не показываются. Вложенность не поддерживается, открывать и
  закрывать маркеры нужно в пределах одной строки. Обычный текст без маркеров
  остаётся нейтральным.
- Строка вида `|ячейка|ячейка|` выводится как строка колонок: две ячейки —
  пропорция 39/61, три и четыре — равные колонки. Внутри ячеек работает та же
  разметка `[[...]]`/`{{...}}`. Используй для полей, которые в скане стоят в
  одну строку (например, пункты 2 и 3 анкеты). Символ `|` вне такой строки не
  является разметкой.
- Текст страницы выравнивается по ширине (`justify`) без автопереносов;
  заголовки и подзаголовки остаются центрированными.

Эти операции доступны через CLI (`call sheet.add`, `call protocol.replacePages`)
и через MCP-инструмент `editor_call` с тем же `op`. В интерфейсе редактора
страницы по-прежнему можно добавлять, заменять и переводить вручную.

### E. Страница-бланк и библиотека форм (версия 1.4.0, девять шаблонов)

Страница протокола может быть либо обычным текстом (`blockId`), либо формой:
`page.form = { templateId, templateVersion, fields: { fieldId: "blk_..." } }`.
Каждое значение формы хранится в отдельном обычном текстовом блоке, поэтому
его перевод — обычный ключ `blocks[blockId]` в `sheet.translations[lang]`.
Шапка и печатные подписи берутся из встроенной библиотеки `core/forms.js`;
для шаблона есть русский и английский варианты.

- `form.list` → `{ templates: [{ id, version, names, descriptions, languages, fields }] }`.
  В библиотеке девять шаблонов; реестр версионный (`get(id)` — последняя версия,
  `get(id, version)` — точная или `null`, `getLatest`, `getVersion`, `versions`).
  Шесть бланков допроса свидетеля:
  - `witness-protocol-1959-v1`, версия 3, 29 полей — первый лист «Следователь Прокуратуры»;
  - `witness-protocol-prosecutor-1959-v1`, версия 1, 29 полей — первый лист «Прокурор»;
  - `witness-protocol-prosecutor-department-1959-v1`, версия 1, 30 полей — «Прокурор следственного отдела»;
  - `witness-protocol-1959-flex-v1`, версия 1, 27 полей — свободная шапка;
  - `witness-continuation-1959-v1`, версия 1, 1 поле `testimony` — продолжение с «Свидетель показал:»;
  - `witness-continuation-blank-1959-v1`, версия 1, 1 поле `testimony` — продолжение без печатной строки.
  Три экспертных бланка (л. 381–383 дела):
  - `expert-interrogation-1959-v1`, версия 1, 23 поля (л. 381, форма № 3): `day, month, yearDigit, prosecutorTitle, prosecutorOffice, prosecutorRank, prosecutorName, fio, birthYear, birthPlace, birthPlaceLine2, education, educationLine2, specialTraining, works, experience, position, party, criminalRecord, address, addressLine2, expertSignature, investigatorSignature`;
  - `expert-interrogation-conclusion-1959-v1`, версия 1, поле `conclusionText` (л. 381 об., «Текст заключения экспертизы*)» и сноска);
  - `expert-interrogation-continuation-1959-v1`, версия 1, поле `conclusionText` (л. 382–383, без печатных строк).
  Все поля экспертных шаблонов помечены `auto:false` (рукописные значения не переводятся машинно).
- `protocol.addFormPage { sheetId, templateId, scanFileId?, scanWidth?, scanHeight?, values? }`
  добавляет в протокол новую страницу-бланк с текстовыми блоками полей
  выбранного шаблона (29 у первого листа, 1 у продолжения).
  `values` — объект `{fieldId: text}`. В ответе `page.fields` — соответствие
  fieldId → blockId.
- `protocol.addMissingPage { sheetId, index?, afterPageId?, label?, width?, height? }`
  вставляет страницу-пропуск: без скана и текста, с `missing: true` и
  `missingLabel` (например, «Оборот л. 42»). В интерфейсе она показывается
  большим знаком «!» и надписью «Лист отсутствует», а `project.check` даёт
  предупреждение `protocolPageMissing`. Страница сохраняется в `.unk`.
- `protocol.applyForm { sheetId, pageId, templateId, values? }` превращает
  существующую страницу (обычно текстовую) в страницу-бланк. Старый текстовый
  блок страницы и его переводы удаляются; сканы, размеры и id страницы
  сохраняются. Возвращаются `page.fields`.
- Значения полей после импорта можно менять через `block.update {sheetId,
  blockId, text}`. Переводы — через `sheet.setTranslation` по `blockId`.
- В шаблоне версии 3 пустые подчёркнутые строки бланка — отдельные поля
  (`interrogationOfficeLine2`, `educationLine2`, `occupationAtTimeLine2`,
  `punishment`, `relationLine2` и др.), которые остаются пустыми, пока в них
  ничего не вписано. Поля `crossedRole` в шаблоне нет; в головной строке
  напечатаны «Следователь Прокуратуры» (EN «Investigator, Prosecutor’s
  Office») — слова «Следователь»/«Investigator» являются обычным печатным
  текстом, не полем. Область после «района Свердловской области» — одна
  панель `.pf-head__panel` с общей линией; внутри неё два поля:
  `prosecutorRank` (классный чин) и `prosecutorName` (фамилия). Поля `caseNo`, `caseYearDigit` и `prosecutorName`
  добавлены по верхним реквизитам и строке прокурора оригинала. У
  формы включены табличные цифры (`lining-nums`), чтобы «3» не опускалась
  ниже строки; в английской форме подписи сокращены, чтобы строки и поля не
  смещались относительно русского варианта.
- В шаблоне «Место рождения» и «Постоянное местожительство» разбиты на две
  строки-поля (`birthPlace` + `birthPlaceLine2`, `address` + `addressLine2`),
  как на скане. При повторном применении той же формы значения и переводы
  сохраняются полностью. При смене шаблона/версии значения и переводы
  переносятся для совпадающих `fieldId`, новые поля создаются, лишние блоки
  удаляются вместе с их переводами.
- Поле с `auto: false` (ФИО, место рождения, адрес, подпись, город прокурора)
  не должно переводиться машинно: для него нужна транскрипция вручную.
  Автоматический перевод в интерфейсе и `sheet.translate` такие поля пропускают.
- Страницы продолжения сделаны настоящими бланками: печатная строка (если она
  есть) приходит из шаблона и не является полем; рукописный массив хранится
  в одном многострочном поле `testimony` и выводится курсивом по ширине.
  Печатная строка «Свидетель показал:» в текст поля не входит.

В интерфейсе редактора кнопка «+ Бланк» открывает библиотеку форм и добавляет
новую страницу-бланк. Существующую страницу можно перевести в форму через
`protocol.applyForm`; отдельной кнопки для этого пока нет.

### F. Лист «Документ» (архивные акты, постановления, письма и другие материалы)

Вид листа `kind:"document"` предназначен для документов, которые не являются
протоколом допроса. У листа есть метаданные `document` (`schema:1`, `key` —
стабильный идентификатор источника, `volume`, `originLang`, `docType`,
`subtype`, `archivalRef{sheet,from,to}`, `dateText`, `dateNormalized`,
`author`, `institution`, `source{ruUrl,enUrl,retrievedAt,note}`, `rights`,
`aliases[]`, `aggregate`, `notes`) и массив страниц `pages` на верхнем уровне.

Страница документа: `id`, `label`, `side`, `sourceAnchor`, `sourceTextHash`,
`scanFileId`, `scanWidth`, `scanHeight`, `scanStatus` (`present|pending|missing|none`),
`textStatus` (`transcribed|pending|none|illegible`), `blockId` для текста,
`missing`/`missingLabel` для пропуска, при необходимости `form`. Текст страниц
хранится обычными текстовыми блоками листа; переводы — штатные.

- `sheet.add { sectionId, kind:"document", title?, document? }` создаёт лист
  документа в книге или корне (не в «Участниках» и не в файловых хранилищах).
  Ответ: `{ id, title, sectionId, kind:"document", document, pages }`.
- `document.setMeta { sheetId, document }` меняет метаданные; `key` не может
  стать пустым.
- `document.replacePages { sheetId, pages:[{ scanFileId?, scanWidth?, scanHeight?,
  scanStatus?, label?, side?, sourceAnchor?, text?, textStatus?, missing?,
  missingLabel?, sourceTextHash? }] }` полностью заменяет страницы документа.
  Сканы должны лежать в разделе «Сканы документов». Ответ — страницы с их `id`
  и `blockId`.
- Для документа `document.originLang` определяет язык оригинала: например,
  для `en`-документа в русском проекте требуется перевод на `ru`, а `en` не
  требуется. `project.check` даёт `documentPageMissing`, `documentNoScan`,
  `documentNoText`; при `pending`/`none` соответствующие предупреждения не
  выдаются.

### G. Типографика текстовых страниц

Текст страницы документа или протокола (текстовый блок) может содержать
строковые маркеры оформления. Они не входят в текст при чтении:

- `# Текст` — главный заголовок: по центру, прописные, разреженные литеры;
- `## Текст` — подзаголовок: по центру;
- `### Текст` — раздел/рубрика: слева, полужирный;
- `_ Текст` — строка без красной строки (реквизиты, адресат, перечень);
- `> Текст` — строка по правому краю (дата, подпись);
- `^ Текст` — строка по центру обычным шрифтом (номер страницы, город);
- `~ Текст` — мелкое примечание/сноска;
- строка без префикса — абзац с красной строкой и выключкой по ширине;
- пустая строка — интервал;
- `|ячейка|ячейка|…|` — табличная строка (до 8+ колонок; строка-разделитель из дефисов игнорируется).

Слова, пунктуация и регистр источника не меняются — добавляются только
маркеры и (при необходимости) пустые строки. `[[…]]` и `{{…}}` внутри
строк работают как прежде. В обычных (не документных) листах действует
старая разметка: `##` — заголовок, `> ` — цитата, `- ` — список.

## 3. Рабочий процесс

1. Проверь `status`. Если редактора нет — скажи пользователю открыть
   `START-EDITOR.cmd`.
2. Создай проект: `project.create` (`template`: `"case"` — дело с готовым
   деревом, `"blank"` — пустой; `originLang`: `ru/en/de/es/pt/fr/ja/zh/ar/tr`).
3. Найди материал в интернете своими инструментами, скачай файлы в
   локальную папку. Редактор сам не скачивает произвольные URL.
4. Получи структуру: `project.get` (или `get` в CLI). Запомни id:
   special-листов `author`/`general`, книги, листа, разделов `photo`,
   `audio`, `video`, `documents`.
5. Заполни `special.update {kind:"general"|"author", data:{...}}`.
6. Пиши листы: `sheet.rename`, `sheet.set_text`, `block.addText`,
   `block.update`, `block.move`, `block.remove`.
7. Загрузи файлы: `file_add({sectionId, path})` / CLI `upload`.
   Для фото редактор сам создаст уменьшенные варианты. Затем
   `block_add_images` или `block_add_image` с `fileId` из ответа,
   подписи — `block_set_caption` или поле `caption`.
8. Ссылки: `sheet_add_link`, `link_update`, `link_remove`.
9. Переводы: `general_set_translation` и `sheet_set_translation` для
   каждого языка, кроме оригинала. Или `general_translate`/`sheet_translate`
   для машинного перевода незаполненных полей.
10. `project_check`: публикация требует 10 языковых версий (оригинал + 9).
    Блокирующие замечания нужно исправить; предупреждения допустимы.
11. Сохрани результат: `project_export({path, format})` / CLI `export`.
    Для обычного файла `format:"unk"`, для сайта `format:"legacy"` (.zip).
12. Если попросили опубликовать: `project_publish` доступен только в
    онлайн-редакторе с входом в админку. В офлайн-комплекте он вернёт ошибку.

## 4. Справочник операций API

Формат прямого вызова: `{"op":"имя","args":{...},"client":"Агент"}`.
В CLI: `call имя @args.json` (JSON в файле UTF-8). Для MCP используй
одноимённые инструменты.

### Проект
- `state` → `{activeId, project, open, mode, projectMode, uiLang, bridge}`
- `project.list` → `{projects:[...]}`
- `project.open {id}` — открыть существующий
- `project.create {title?, template?:"case"|"blank", originLang?}`
- `project.get {id?}` → `{project}`
- `project.update {title?, originLang?}`
- `project.close {id?}`
- `project.mode {mode:"read"|"edit", id?}`
- `project.check {id?}` → `{blocking:[...], warnings:[...]}`
- `project.save {id?}` — сохранить во внутреннее хранилище
- `project.export {format?:"unk"|"legacy", id?}` → `{fileName,size,dataBase64,...}`
- `project.import {stagedId?, dataBase64?, name?, mime?}` → новый проект
- `project.publish {id?}` → `{article:{id,no,path,...}}` (онлайн)
- `ui.select {id}` — выбрать лист/раздел/особый лист, id проекта или `journal`
- `ui.setLanguage {lang}` — язык интерфейса
- `history.undo`, `history.redo`

### Разделы и листы
- `section.add {kind:"book"|"photo"|"audio"|"video"|"documents"|"scans"|"tray", title?}`
  — `title` учитывается только для `book`; у хранилищ название всегда системное
  (по типу раздела), переданный `title` игнорируется
- `section.rename {id,title}` — только для `book`; переименование хранилищ
  запрещено (ошибка «Название хранилища задаётся его типом и не меняется.»)
- `section.move {id,targetId,position:"before"|"after"|"inside"}`
  (в конец корня: `targetId` = id проекта, `position:"inside"`)
- `section.remove {id}`
- `sheet.add {sectionId?, kind?:"biography"|"card"|"protocol"|"document", title?, text?, document?}`, `sheet.rename {sheetId,title}`
- `document.setMeta {sheetId, document}`, `document.replacePages {sheetId, pages}`
- `protocol.replacePages {sheetId, pages:[{scanFileId?, scanWidth?, scanHeight?, text?}]}`
- `protocol.addMissingPage {sheetId, index?|afterPageId?, label?, width?, height?}`
  — вставка страницы-пропуска (`missing: true`, без скана/текста; UI показывает
  «Лист отсутствует», `project.check` — `protocolPageMissing`)
- `sheet.move {sheetId,targetId,position}`
- `sheet.remove {sheetId}`

### Карточки, возраст и ID участников

- `biography.update {sheetId, data:{role?, birthDate?, deathDate?, birthPlace?,
  height?, status?, summary?, earlyYears?, involvement?, laterLife?, uncertain?,
  portraitCaption?, category?}}` изменяет поля биографии;
  `card.update {sheetId, data:{birthDate?, birthYear?, firstInterrogationDate?,
  status?, position?, role?, category?}}` — поля карточки. `position` — должность
  или занятие из протокола; `role` — роль в событии или деле.
- ID участника (`bio.idCode` у биографии, `card.idCode` у карточки) присваивается
  системой при создании и не редактируется вручную. Операции `biography.update`
  и `card.update` отклоняют переданный `idCode`. Отсутствие ID и дубликаты
  проверяются `project.check`: предупреждения `participantIdMissing` и
  `participantIdDuplicate`. Номера не переиспользуются: после удаления карточки
  следующий участник получает новый ID (в проекте хранится `participantSeq`).
- `birthDate` карточки — полная дата `YYYY-MM-DD`; если известен только год
  рождения, используйте `birthYear` (четыре цифры). При наличии полной даты
  год подставляется автоматически. Дата расчёта возраста карточки —
  `firstInterrogationDate` (дата первого допроса); в биографии возраст
  вычисляется на `deathDate`. Текстовое поле `age` не хранится: если исходных
  дат нет, возраст не выводится.
- Статус и роль автоматически получают заглавную букву в начале поля, после
  `;` и после переноса строки.

### Тексты, блоки, ссылки, подписи
- `special.update {kind:"general"|"author", data:{...}}`
  - general: `title, excerpt, body, cat, level, eventDate, place, lat, lon, consequences, source`
  - author: `name, email, phone, consent`
- `sheet.set_text {sheetId,text,blockId?}`
- `block.addText {sheetId,text,index?}` → `{blockId,...}`
  (старый алиас API `sheet.add_text_block` поддерживается как синоним
  `block.addText` и принимает те же аргументы; в MCP оставлен только
  `block_add_text`)
- `block.addImages {sheetId,items?:[{fileId,caption}],layout?:"single"|"pair",index?}`
- `block.addImage {sheetId,fileId,blockId?,caption?,layout?}` — до 2 фото в блоке
- `block.update {sheetId,blockId,text?|layout?|items?}`
- `block.move {sheetId,blockId,direction?:"up"|"down"|index?}`
- `block.remove {sheetId,blockId}`
- `block.setCaption {sheetId,blockId,caption,index?|fileId?}`
- `sheet.add_link {sheetId,title?,url}` → `{linkId}`
- `link.update {sheetId,linkId,title?,url?}`, `link.remove {sheetId,linkId}`

### Файлы
- `file.list {id?}` → `{files:[{id,name,mime,size,sectionId,sectionKind,displayId,variants}]}`
- `file.add {sectionId, stagedId|dataBase64, name?, mime?}` → `{file}`
  (MCP: `file_add` с локальным `path`; CLI: `upload`; фото получают варианты)
- `file.remove {fileId}` — удаляет из проекта и блоков, Undo возвращает

### Переводы
Языки: `ru,en,de,es,pt,fr,ja,zh,ar,tr`. Оригинал — `project.originLang`,
переводы хранятся для каждого из 9 остальных.
- `sheet.setTranslation {sheetId,lang,translation:{title,blocks{blockId:text},
  captions{"blockId:index":text},bio{key:text},card{status,position,role},
  links{linkId:{title,url}},engine?},replace?}`. Поля `bio` и `card` относятся к
  переводимым полям соответствующих листов; для карточки это `card.status`,
  `card.position`, `card.role`. Их отсутствие для непустых полей блокирует
  `project.check` и публикацию (`translationMissing`).
- `general.setTranslation {lang,translation:{title,excerpt,body,consequences,source,place,engine?},replace?}`
- `sheet.translate {sheetId,lang,overwrite?}`, `general.translate {lang,overwrite?}`
  — машинный перевод незаполненных полей через сервис перевода

## 5. Как получить готовый файл на компьютере

Самый простой путь для MCP: `project_export({path:"C:\\...\\Дело.unk"})`.
Для CLI: `export "C:\\...\\Дело.unk"`. Для агента с прямым HTTP:

```js
const fs = require("fs"), os = require("os"), path = require("path");
const token = (process.env.UNK_EDITOR_TOKEN || fs.readFileSync(
  path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
    "UNK", "editor-bridge", "token"), "utf8")).trim();
const r = await fetch("http://127.0.0.1:4318/api/agent/execute", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
  body: JSON.stringify({ op: "project.export", args: { format: "unk" }, client: "Мой агент" })
});
const info = await r.json();
fs.writeFileSync("C:\\...\\Дело.unk", Buffer.from(info.result.dataBase64, "base64"));
```

Для POSIX путь к токену другой (см. раздел 1); проще использовать CLI или
MCP, которые находят его сами.

`project.export` можно вызывать после любых правок и перезаписывать тот же
файл — это ожидаемая работа. `project.save` сохраняет только внутри
редактора и НЕ создаёт файл .unk на компьютере.

## 6. Журнал и ошибки

Любое изменение через агента пишется в журнал проекта как `AI · Имя`.
Undo/Redo общие с пользователем. При ошибке вернётся текст с причиной:
неверный id, формат файла, нет перевода и т. п. Исправь и повтори.

Не выдумывай источники и подписи: загружай только реально найденные файлы,
проверяй, что подпись соответствует изображению, указывай источник.
