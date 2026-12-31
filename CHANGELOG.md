# Changelog

All notable changes to UNK Editor are documented in this file.

## [1.4.1] - 2026-12-31

### Fixed

- Added delete controls to folders, regular sheets, protocols, documents, cards
  and biographies. The confirmation explains what will be removed; the action
  is recorded in the journal, supports Undo, and returns to the parent folder
  after a sheet is deleted.
- Added a shared nested-node removal helper and updated the editor agent
  operations to use it.
- Added the new interface strings to all nine non-Russian dictionaries.

## [1.4.0] - 2026-12-31

First public source release.

### Added

- Portable offline case editor for Windows and macOS with bundled Node.js
  runtimes in release packages.
- Project structure with folders, text sheets, protocols, documents, cards,
  biographies, participants and media storages.
- `.unk` project package format, local storage, backup snapshots and export.
- Photo and document-scan galleries with zoom, pan and cyclic next/previous
  navigation.
- Project-wide search with results grouped by type, path and text snippets.
- In-app navigation history: Back, Up one level and a unified pane toolbar.
- Printing for protocols, documents, maps and regular sheets.
- PDF attachment workflows through the common add menus.
- Ten interface languages and optional machine translation.
- Background editor host with automatic local server recovery and stable
  access for already open tabs.
- User data stored in the user profile, outside the application folder.
- AI agent integration through MCP, CLI and local HTTP bridge.
