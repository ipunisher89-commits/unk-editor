# Bundled Node.js runtimes

Source repository does not contain the Node.js binaries: they are large
(95–143 MB) and the macOS files exceed GitHub's 100 MB per-file limit.

Ready-to-run kits with Node.js 26.13.1 already included are published as
release assets:

- `UNK-editor-windows-x64.zip` — Windows x64, contains `node.exe`;
- `UNK-editor-macos-arm64.zip` — Apple Silicon, contains `mac-arm64/node`;
- `UNK-editor-macos-x64.zip` — Intel, contains `mac-x64/node`.

Each archive contains only the Node.js 26.13.1 runtime for its target platform.

For a source build, install Node.js 22+ to run the build and tests. To assemble
a portable kit, place the official Node.js 26.13.1 binaries here:

- Windows x64: `node.exe`
- macOS Apple Silicon: `mac-arm64/node`
- macOS Intel: `mac-x64/node`

Keep the accompanying `NODE-LICENSE.txt` files next to the binaries.
