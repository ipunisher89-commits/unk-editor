import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const tests = [
  "test-editor-core.mjs",
  "test-editor-document.mjs",
  "test-editor-package.mjs"
];

for (const file of tests) {
  console.log("--- " + file);
  const result = spawnSync(process.execPath, [path.join(dir, file)], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status == null ? 1 : result.status);
}

console.log("All UNK Editor tests passed.");
