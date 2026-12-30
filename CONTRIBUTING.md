# Contributing to UNK Editor

Thanks for your interest in improving UNK Editor.

## Repository scope

This repository contains the editor application: UI, core logic, offline
bridge, launchers, agent tooling and tests. The website backend and private
case materials are not part of this repository.

## Requirements

- Node.js 22 or newer (Node.js 26.13.1 is used for release builds).
- No npm dependencies are required; the editor uses Node.js built-ins.

## Build

From the repository root:

```sh
npm run build
```

or:

```sh
node app/tools/build-editor.js
```

The build updates the public site shell, admin shell and standalone offline
editor in `app/site/`. On Windows with the bundled runtime present,
`app/BUILD-EDITOR.cmd` does the same.

## Tests

```sh
npm test
```

Please run the tests before opening a pull request.

Maintainers and AI agents continuing this repository should start with
[HANDOFF.md](HANDOFF.md) and [AGENTS.md](AGENTS.md).

## Runtimes and release archives

`app/runtime` intentionally excludes the Node.js executables from Git. macOS
binaries are over GitHub's 100 MB per-file limit. Ready-to-run kits with
Node.js 26.13.1 are published as GitHub Release assets. Each kit contains only
the runtime for its target platform and architecture.

Do not commit:

- `app/data/`, `app/tmp/` or `app/release/`;
- `.unk` files, user media, backups or logs;
- `.env` files, tokens or credentials;
- Node.js runtime binaries.

## Pull requests

Keep changes focused. Describe what changed and how it was tested. By
contributing, you agree that your changes are licensed under the MIT License.
