UNK-editor 1.4.0 — local-first editor for cases and collections
===============================================================

WHAT IS UNK EDITOR
------------------
UNK Editor turns scattered materials into one structured, browsable
collection. Texts, photographs, scans, audio, video and PDF files are brought
together in folders, sheets and participant cards, with convenient navigation
between files.

It is made for archives and documentary collections, preparing publications,
scientific and humanities projects, and creative work that needs a clear
structure and easy navigation among its materials. Projects are saved locally
in the .unk format and open without an internet connection.

The editor runs on Windows and macOS. Ready-to-run kits are published in
GitHub Releases.

In the kit root:
  README.txt
  START-EDITOR.exe   launcher for Windows x64
  START-EDITOR.app   launcher for macOS 13.5+ (Apple Silicon and Intel)
  app\

This repository contains the UNK Editor source code and documentation. Node.js
runtime binaries are not stored in Git; ready-to-run kits for Windows and
macOS are published on the GitHub Releases page.

In Windows Explorer, START-EDITOR.app looks like a folder — that is normal,
it is a macOS application.

LAUNCHING ON WINDOWS
--------------------
Double-click START-EDITOR.exe. The launcher has the UNK brand icon. Your
browser will open the offline editor. The editor runs in the background by
itself: no windows need to stay open. You can close the tab and reopen the
editor later with the same shortcut — projects will stay in place.

Alternative: double-click app\START-EDITOR.cmd. It launches the same editor;
the command-line window closes automatically.

In a release kit there is no need to install Node.js: it is already bundled at
app\runtime\node.exe (Windows x64). No internet connection is needed; it may
only be required for machine translation.

LAUNCHING ON MACOS
------------------
Requires macOS 13.5 or later and a Mac with Apple Silicon or Intel. In a
release kit Node.js installation is not required: the Apple Silicon kit
bundles app\runtime\mac-arm64\node, and the Intel kit bundles
app\runtime\mac-x64\node (both official Node.js 26.13.1). Download the kit
matching your Mac.

To move the kit, take the entire UNK-editor folder and archive it. There are
no ready-made copies or separate archives inside the kit. The editor folder
contains no user cases: projects and files are stored separately, in the
user profile.

A ZIP created in Windows Explorer may not preserve Unix execute permissions.
If after extracting on Mac START-EDITOR.app does not open or Terminal says
“permission denied”, run once in Terminal:
  cd "/full/path/to/UNK-editor"
  chmod +x START-EDITOR.app/Contents/MacOS/START-EDITOR app/launchers/mac/START-EDITOR.command app/runtime/mac-*/node

1. Extract your archive on the Mac.
2. Move the entire UNK-editor folder to Documents or Desktop.
   Do not move START-EDITOR.app alone without the app folder.
3. Right-click START-EDITOR.app → “Open” → “Open”.
4. Your browser will open. Terminal does not appear; the editor runs in the
   background, and no windows need to stay open.

On first launch macOS may warn that the application is not signed: this is
expected. Allow it in “System Settings → Privacy & Security → Open Anyway”.
If macOS says the application is damaged or the .app does not start, open
Terminal and run:
  xattr -dr com.apple.quarantine "/full/path/to/UNK-editor"
Then launch START-EDITOR.app again.

Alternative launch on Mac via Terminal:
  cd "/full/path/to/UNK-editor"
  ./app/launchers/mac/START-EDITOR.command

START-EDITOR.app starts the editor directly, without Terminal. The alternative
START-EDITOR.command does the same via Terminal; its window can be closed
right after the browser opens. Apple Silicon uses
app/runtime/mac-arm64/node, Intel uses app/runtime/mac-x64/node. If the
browser does not open by itself, launch the editor again; if the .app does not
start, the alternative .command will show the reason in the Terminal window.

DEVELOPMENT (SOURCE REPOSITORY)
-------------------------------
Requirements: Git and Node.js 22 or newer (Node.js 26.13.1 is used for release
builds). There are no npm dependencies.

Build the site shells and standalone offline editor from the repository root:
  npm run build
  # or: node app/tools/build-editor.js

Run the portable editor tests:
  npm test

For the maintainer and AI-agent handoff, release checklist and GitHub publishing
instructions, see [HANDOFF.md](HANDOFF.md) and [AGENTS.md](AGENTS.md).

The final site wrappers are build outputs of the shared editor codebase and are
kept in app\site for convenience. The website backend is not part of this
repository.

Node.js runtime binaries are intentionally excluded from Git: the macOS
binaries are larger than GitHub's 100 MB per-file limit. Ready-to-run kits are
attached to GitHub Releases. See CONTRIBUTING.md and app\runtime\README.md for
packaging details.

WHAT IS INSIDE app\
------------------
  BUILD-EDITOR.cmd       rebuild the editor from sources
  CONNECT-AGENT.cmd      connect an AI agent (unchanged)
  AGENT.md               instructions for the AI agent
  VERSION.txt            version and build parameters
  runtime\               Node.js 26.13.1 bundled in release kits (matching architecture)
  tools\                 bridge, background supervisor, MCP, CLI, builders and launcher sources
  launchers\mac\         alternative terminal launch for macOS
  site\                  editor sources and ready-made site shells
    editor.html          public site page
    admin\editor-v2.html admin site page
    assets\editor\       shared JS/CSS and site integration
      editor-site.css    publishing styles (site only)
    assets\favicon.svg   original brand icon
    assets\favicon.ico   multi-size icon for START-EDITOR.exe
    assets\favicon.icns  multi-size icon for START-EDITOR.app
    offline\unk-editor-1.0.html  standalone single-file editor

ONE VERSION, ONE FORMAT
-----------------------
The offline editor for Windows and macOS and the site pages are built from
one codebase and share one version — 1.4.0. The main project format is .unk.
Only the launchers and bundled Node.js differ between platforms; the editor
sources are shared.

Site features — publishing, submitting for review, “Open on site”, .zip export
for the site and online storage — remain in the site wrapper (site\editor.html
and site\admin\editor-v2.html). These blocks, their code, styles and interface
strings do not enter the offline build and are not mentioned there. The
offline editor saves projects only as .unk and works without a network.

FOR THE SITE
------------
The contents of app\site\ are embedded into the site:
  site\editor.html                -> /editor
  site\admin\editor-v2.html       -> admin editor
  site\assets\editor\**           -> /assets/editor/**
  site\assets\fonts\**            -> /assets/fonts/**
  site\assets\favicon.*           -> /assets/
  site\offline\unk-editor-1.0.html -> /offline/unk-editor-1.0.html

The site pages use the same editor and include the site blocks at build time.
There is no separate editor version for the site.

If the site still has kit download buttons, archive the entire UNK-editor
folder and place that ZIP as site\offline\UNK-editor-agent-kit-full.zip.
Do not put a copy of the ZIP inside the folder itself.

REBUILDING
----------
After editing sources, run app\BUILD-EDITOR.cmd. It updates both site pages,
the offline file and the parameters in app\VERSION.txt. This is not required
for normal use.

The Windows launcher is rebuilt only when the wrapper or icon changes:
  powershell -NoProfile -ExecutionPolicy Bypass -File app\tools\launcher\build-launcher.ps1

The macOS shell START-EDITOR.app is rebuilt by this command from the app folder:
  runtime\node.exe tools\launcher\build-mac-bundle.js

AI AGENT
--------
The kit already includes everything for an AI agent: app\CONNECT-AGENT.cmd,
app\AGENT.md, app\tools\editor-mcp.js (45 tools), app\tools\editor-agent-cli.js
and app\tools\editor-agent-connect.js.

How to connect an agent:
1. Launch START-EDITOR.exe and open a project in the editor.
2. Double-click app\CONNECT-AGENT.cmd. It creates configs with paths specific
   to this folder and copies JSON to the clipboard. Files: mcp-config.json,
   .mcp.json, .cursor\mcp.json, .vscode\mcp.json, AGENT-PROMPT.txt.
3. Add the unk-editor config to your agent's MCP settings: Claude Desktop,
   Cursor and other MCP clients — paste the JSON from mcp-config.json; Claude
   Code or Cursor opened in this folder will see .mcp.json and .cursor\mcp.json;
   VS Code — .vscode\mcp.json.
4. Restart the agent and write: “Start making a project in the editor”
   (in Russian: «Начинай делать проект в редакторе»).

If your agent does not support MCP but can read files and run commands, give
it AGENT-PROMPT.txt or ask it to read app\AGENT.md. If you moved the folder to
another location, run CONNECT-AGENT.cmd again.

The agent can create a project, fill in general information and the author,
build the structure, write sheets, upload photos/audio/video/documents from
the computer, caption photos, add links, translate into 10 languages, validate
the project, use Undo/Redo, import .unk and save the finished .unk file (or
site .zip) to any folder — repeatedly, as many times as needed. The offline
kit saves the .unk file to your computer; publishing to the site is available
only in the online editor with admin login.

CLI commands from the app folder (you can use node instead of runtime\node.exe):
  runtime\node.exe tools\editor-agent-cli.js help
  runtime\node.exe tools\editor-agent-cli.js status
  runtime\node.exe tools\editor-agent-cli.js editors
  runtime\node.exe tools\editor-agent-cli.js --editor ed_... status
  runtime\node.exe tools\editor-agent-cli.js call project.create @args.json
  runtime\node.exe tools\editor-agent-cli.js upload <sectionId> C:\path\photo.jpg
  runtime\node.exe tools\editor-agent-cli.js export "C:\Users\me\Documents\My case.unk"

For call with JSON, create args.json in UTF-8 containing
{"template":"case","title":"My case"} and pass @args.json — this works in
both cmd.exe and PowerShell without quoting issues or problems with Cyrillic.
With several tabs open, specify --editor <editorId> (or UNK_EDITOR_ID); the
editors command lists the tabs.

On macOS, run the same commands with the bundled Node.js from the app folder:
  cd "/full/path/to/UNK-editor/app"
  ./runtime/mac-arm64/node tools/editor-agent-cli.js status
For Intel, replace mac-arm64 with mac-x64. CONNECT-AGENT.cmd is a Windows
script; on macOS configure MCP manually according to app\AGENT.md.

DATA
----
Projects and files of the offline editor are stored in the user profile, not
in the program folder:
  Windows: %LOCALAPPDATA%\UNK\Editor\editor-offline
  macOS:   ~/Library/Application Support/UNK/Editor/editor-offline

Therefore, the whole UNK-editor folder can be archived and shared: it contains
no cases. Projects from older versions stored in app\data\editor-offline are
moved to the user profile automatically on first launch. Temporary files are
also stored outside the kit, in the system temporary folder.

SECURITY
--------
The local bridge is available only on this computer at 127.0.0.1:4318 and is
protected by a random token. The token is created on first launch and stored
only for the current user:
  Windows: %LOCALAPPDATA%\UNK\editor-bridge\token
  macOS:   ~/.local/state/unk-editor/bridge-token
The browser receives the HttpOnly cookie automatically when launched through
START-EDITOR.exe. CLI and MCP read the token file themselves; there is no need
to pass it in commands. Requests without a token and from a foreign Origin
(including sandbox-iframe and file://) are rejected. The token persists between
launches, so open tabs survive the automatic server restart.

The token protects against third-party sites, browser sandboxes and other OS
users. A program launched under the same Windows user can still read the token
and the project files — do not run unknown programs under your account and do
not leave the editor open on a shared computer.

LICENSE
-------
UNK Editor is released under the MIT License. See LICENSE for the full text.
Third-party components and font licenses are listed in THIRD-PARTY-NOTICES.md.

====================================================================

UNK-editor 1.4.0 — локальный редактор для дел и коллекций
========================================================

ЧТО ТАКОЕ UNK EDITOR
--------------------
UNK Editor превращает разрозненные материалы в единую структурированную
коллекцию, удобную для просмотра. Тексты, фотографии, сканы, аудио, видео и
PDF-файлы собираются вместе в папках, листах и карточках участников, а между
файлами можно удобно перемещаться.

Редактор подходит для архивов и документальных собраний, оформления публикаций,
научных и гуманитарных проектов, а также творческих задач, где важны понятная
структура и лёгкая навигация среди материалов. Проекты сохраняются локально в
формате .unk и открываются без подключения к интернету.

Редактор работает на Windows и macOS. Готовые комплекты публикуются на
странице GitHub Releases.

В корне комплекта:
  README.txt
  START-EDITOR.exe   запуск для Windows x64
  START-EDITOR.app   запуск для macOS 13.5+ (Apple Silicon и Intel)
  app\

В этом репозитории находятся исходники и документация UNK Editor. Двоичные
файлы Node.js в Git не хранятся; готовые комплекты для Windows и macOS
публикуются на странице GitHub Releases.

В Проводнике Windows файл START-EDITOR.app выглядит как папка — это
нормально, это macOS-приложение.

ЗАПУСК В WINDOWS
----------------
Дважды щёлкните START-EDITOR.exe. У запуска фирменная иконка UNK.
Откроется браузер с офлайн-редактором. Редактор сам работает в фоне:
никакие окна держать открытыми не нужно. Можно закрыть вкладку и позже
снова открыть редактор тем же ярлыком — проекты останутся на месте.

Запасной способ: двойной щелчок по app\START-EDITOR.cmd. Он запускает
тот же редактор; окно командной строки закроется само.

В готовом комплекте Node.js устанавливать не нужно: он уже в app\runtime\node.exe
(Windows x64). Интернет не нужен; он может понадобиться только для машинного
перевода.

ЗАПУСК В MACOS
---------------
Нужны macOS 13.5 или новее и Mac с Apple Silicon либо Intel. В готовом
комплекте установка Node.js не требуется: сборка для Apple Silicon содержит
app\runtime\mac-arm64\node, для Intel — app\runtime\mac-x64\node (официальный
Node.js 26.13.1). Скачайте комплект для своей архитектуры.

Для переноса возьмите всю папку UNK-editor целиком и заархивируйте её.
Готовых копий и отдельных архивов внутри комплекта нет. В папке редактора
нет пользовательских дел: проекты и файлы хранятся отдельно, в профиле
пользователя.

ZIP, собранный в Проводнике Windows, может не сохранить Unix-права запуска.
Если после распаковки на Mac START-EDITOR.app не открывается или Терминал
пишет «permission denied», выполните в Терминале один раз:
  cd "/полный/путь/к/UNK-editor"
  chmod +x START-EDITOR.app/Contents/MacOS/START-EDITOR app/launchers/mac/START-EDITOR.command app/runtime/mac-*/node

1. Распакуйте свой архив на Mac.
2. Перенесите всю папку UNK-editor в Документы или на Рабочий стол.
   Не переносите один START-EDITOR.app отдельно от папки app.
3. Щёлкните START-EDITOR.app правой кнопкой → «Открыть» → «Открыть».
4. Откроется браузер. Терминал не открывается; редактор работает в фоне,
   и никакие окна держать открытыми не нужно.

При первом запуске macOS может предупредить, что приложение не подписано:
это ожидаемо. Разрешите запуск в «Системные настройки → Конфиденциальность
и безопасность → Открыть всё равно». Если macOS пишет, что приложение
повреждено, или не запускается .app, откройте Терминал и выполните:
  xattr -dr com.apple.quarantine "/полный/путь/к/UNK-editor"
После этого запустите START-EDITOR.app снова.

Запасной запуск на Mac через Терминал:
  cd "/полный/путь/к/UNK-editor"
  ./app/launchers/mac/START-EDITOR.command

START-EDITOR.app запускает редактор сразу, без Терминала. Запасной
START-EDITOR.command делает то же самое через Терминал; его окно можно
закрыть сразу после открытия браузера. На Apple Silicon используется
app/runtime/mac-arm64/node, на Intel — app/runtime/mac-x64/node. Если
браузер не открылся сам, запустите редактор ещё раз; если .app не
запускается, запасной .command покажет причину в окне Терминала.

РАЗРАБОТКА (ИСХОДНЫЙ РЕПОЗИТОРИЙ)
---------------------------------
Для сборки нужны Git и Node.js 22 или новее (релизы собираются на Node.js
26.13.1). Зависимостей npm нет.

Сборка оболочек и автономного офлайн-редактора из корня репозитория:
  npm run build
  # или: node app/tools/build-editor.js

Запуск переносимых тестов редактора:
  npm test

Памятка для следующего чата/сопровождающего, чек-лист релиза и публикация на
GitHub — в [HANDOFF.md](HANDOFF.md) и [AGENTS.md](AGENTS.md).

Готовые сайтовые оболочки — результат сборки общей кодовой базы редактора;
они оставлены в app\site для удобства. Серверная часть сайта в этот репозиторий
не входит.

Двоичные файлы Node.js намеренно исключены из Git: macOS-файлы превышают
лимит GitHub в 100 МБ на файл. Готовые комплекты прикрепляются к GitHub
Releases. Подробности — в CONTRIBUTING.md и app\runtime\README.md.

ЧТО ВНУТРИ app\
---------------
  BUILD-EDITOR.cmd       пересборка редактора из исходников
  CONNECT-AGENT.cmd      подключение ИИ-агента (не изменялся)
  AGENT.md               инструкция для ИИ-агента
  VERSION.txt            версия и параметры сборки
  runtime\               Node.js 26.13.1 в релизных комплектах (рантайм своей архитектуры)
  tools\                 мост, фоновый хранитель, MCP, CLI, сборщики и исходники лаунчеров
  launchers\mac\         терминальный запуск редактора на macOS
  site\                  исходники редактора и готовые оболочки для сайта
    editor.html          публичная страница сайта
    admin\editor-v2.html админская страница сайта
    assets\editor\       общие JS/CSS и сайтовая обвязка
      editor-site.css    стили публикации (только для сайта)
    assets\favicon.svg   исходная фирменная иконка
    assets\favicon.ico   многоразмерная иконка для START-EDITOR.exe
    assets\favicon.icns  многоразмерная иконка для START-EDITOR.app
    offline\unk-editor-1.0.html  автономный редактор одним файлом

ОДНА ВЕРСИЯ, ОДИН ФОРМАТ
------------------------
Офлайн-редактор для Windows и macOS и сайтовые страницы собираются из
одной кодовой базы и имеют одну версию — 1.4.0. Основной формат
проекта — .unk. Для платформ отличаются только лаунчеры и встроенный
Node.js; исходники редактора общие.

Сайтовые возможности — публикация, отправка на проверку, «Открыть на сайте»,
экспорт .zip для сайта и онлайн-хранилище — остаются в сайтовой обвязке
(site\editor.html и site\admin\editor-v2.html). В офлайн-сборку эти блоки,
их код, стили и строки интерфейса не попадают и в ней не упоминаются.
Офлайн-редактор сохраняет проекты только в .unk и работает без сети.

ДЛЯ САЙТА
---------
Содержимое app\site\ встраивается в сайт:
  site\editor.html                -> /editor
  site\admin\editor-v2.html       -> админский редактор
  site\assets\editor\**           -> /assets/editor/**
  site\assets\fonts\**            -> /assets/fonts/**
  site\assets\favicon.*           -> /assets/
  site\offline\unk-editor-1.0.html -> /offline/unk-editor-1.0.html

Сайтовые страницы используют тот же редактор и подключают сайтовые
блоки при сборке. Отдельной версии редактора для сайта нет.

Если на сайте остаются кнопки скачивания комплекта, заархивируйте всю
папку UNK-editor и положите этот ZIP как site\offline\UNK-editor-agent-kit-full.zip.
Внутрь самой папки собственный ZIP не кладётся.

ПЕРЕСБОРКА
----------
После правок исходников запустите app\BUILD-EDITOR.cmd. Он обновит обе
сайтовые страницы, офлайн-файл и параметры в app\VERSION.txt. Для обычной
работы это не требуется.

Лаунчер Windows пересобирается только при изменении оболочки или иконки:
  powershell -NoProfile -ExecutionPolicy Bypass -File app\tools\launcher\build-launcher.ps1

macOS-оболочка START-EDITOR.app пересобирается командой из папки app:
  runtime\node.exe tools\launcher\build-mac-bundle.js

ИИ-АГЕНТ
--------
В комплекте уже есть всё для работы ИИ-агента: app\CONNECT-AGENT.cmd,
app\AGENT.md, app\tools\editor-mcp.js (45 инструментов), app\tools\
editor-agent-cli.js и app\tools\editor-agent-connect.js.

Как подключить агента:
1. Запустите START-EDITOR.exe и откройте проект в редакторе.
2. Дважды щёлкните app\CONNECT-AGENT.cmd. Он создаст конфиги с путями этой
   папки и скопирует JSON в буфер обмена. Файлы: mcp-config.json, .mcp.json,
   .cursor\mcp.json, .vscode\mcp.json, AGENT-PROMPT.txt.
3. Добавьте конфиг unk-editor в MCP-настройки агента: Claude Desktop, Cursor
   и другие MCP-клиенты — вставьте JSON из mcp-config.json; Claude Code или
   Cursor, открытые в этой папке, увидят .mcp.json и .cursor\mcp.json;
   VS Code — .vscode\mcp.json.
4. Перезапустите агента и напишите: «Начинай делать проект в редакторе».

Если агент не поддерживает MCP, но умеет читать файлы и выполнять команды,
дайте ему AGENT-PROMPT.txt или попросите прочитать app\AGENT.md. Если папку
перенесли в другое место — снова запустите CONNECT-AGENT.cmd.

Агент умеет создавать проект, заполнять общие данные и автора, строить
структуру, писать листы, загружать фото/аудио/видео/документы с компьютера,
подписывать фото, добавлять ссылки, переводить на 10 языков, проверять
проект, делать Undo/Redo, импортировать .unk и сохранять готовый файл .unk
(или .zip для сайта) в любую папку — повторно, сколько нужно. Офлайн-комплект
сохраняет файл .unk на компьютер; публикация на сайт доступна только в
онлайн-редакторе с входом в админку.

Команды CLI из папки app (вместо runtime\node.exe можно использовать node):
  runtime\node.exe tools\editor-agent-cli.js help
  runtime\node.exe tools\editor-agent-cli.js status
  runtime\node.exe tools\editor-agent-cli.js editors
  runtime\node.exe tools\editor-agent-cli.js --editor ed_... status
  runtime\node.exe tools\editor-agent-cli.js call project.create @args.json
  runtime\node.exe tools\editor-agent-cli.js upload <sectionId> C:\path\photo.jpg
  runtime\node.exe tools\editor-agent-cli.js export "C:\Users\me\Documents\Моё дело.unk"

Для call с JSON создайте args.json в UTF-8 с текстом
{"template":"case","title":"Моё дело"} и передайте @args.json — так работает
и в cmd.exe, и в PowerShell без проблем с кавычками и кириллицей. При
нескольких вкладках укажите --editor <editorId> (или UNK_EDITOR_ID); список
вкладок показывает команда editors.

На macOS те же команды запускайте встроенным Node.js из папки app:
  cd "/полный/путь/к/UNK-editor/app"
  ./runtime/mac-arm64/node tools/editor-agent-cli.js status
Для Intel замените mac-arm64 на mac-x64. CONNECT-AGENT.cmd — Windows-скрипт;
на macOS настройте MCP по app\AGENT.md вручную.

ДАННЫЕ
------
Проекты и файлы офлайн-редактора сохраняются в профиле пользователя,
а не в папке программы:
  Windows: %LOCALAPPDATA%\UNK\Editor\editor-offline
  macOS:   ~/Library/Application Support/UNK/Editor/editor-offline

Поэтому папку UNK-editor можно целиком архивировать и передавать: дел
внутри неё нет. Проекты из старых версий, лежавшие в app\data\editor-offline,
переносятся в профиль пользователя автоматически при первом запуске.
Временные файлы тоже хранятся вне комплекта — в системной папке временных
файлов.

БЕЗОПАСНОСТЬ
------------
Локальный мост доступен только на этом компьютере по адресу 127.0.0.1:4318
и защищён случайным токеном. Токен создаётся при первом запуске и хранится
только у текущего пользователя:
  Windows: %LOCALAPPDATA%\UNK\editor-bridge\token
  macOS:   ~/.local/state/unk-editor/bridge-token
Браузер получает HttpOnly-cookie автоматически при запуске через
START-EDITOR.exe. CLI и MCP читают файл токена сами; передавать его в
командах не нужно. Запросы без токена и с чужим Origin (включая
sandbox-iframe и file://) отклоняются. Токен сохраняется между запусками,
поэтому открытые вкладки переживают автоматический перезапуск сервера.

Токен защищает от сторонних сайтов, песочниц браузера и других пользователей
ОС. Программа, запущенная под тем же пользователем Windows, всё ещё может
прочитать токен и файлы проектов — не запускайте неизвестные программы от
своего имени и не оставляйте редактор открытым на общем компьютере.

ЛИЦЕНЗИЯ
--------
UNK Editor распространяется по лицензии MIT. Полный текст — в файле LICENSE.
Сторонние компоненты и лицензии шрифтов перечислены в THIRD-PARTY-NOTICES.md.
