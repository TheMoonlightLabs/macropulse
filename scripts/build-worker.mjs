import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const quantSrc = readFileSync(resolve(root, "src/quant.mjs"), "utf8");
const workerSrc = readFileSync(resolve(root, "src/worker.mjs"), "utf8");

// Strip the relative import from worker.mjs and inline quant.mjs
const strippedWorker = workerSrc.replace(
  /^import\s+\{[^}]+\}\s+from\s+["']\.\/quant\.mjs["'];?\s*\n/m,
  ""
);

const bundled = `// Auto-generated single-file Cloudflare Worker bundle — do not edit directly.\n${quantSrc}\n${strippedWorker}`;

mkdirSync(resolve(root, "dist"), { recursive: true });
writeFileSync(resolve(root, "dist/worker.mjs"), bundled, "utf8");
console.log("Built dist/worker.mjs (" + bundled.length + " bytes)");
