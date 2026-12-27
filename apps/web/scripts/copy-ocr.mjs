// Copies the text reader for floor plans to where the browser can fetch it, so plans are read on the shopper's device.
import { cpSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const web = createRequire(import.meta.url);
const reader = dirname(web.resolve("tesseract.js/package.json"));
const engine = dirname(createRequire(join(reader, "package.json")).resolve("tesseract.js-core/package.json"));
const english = dirname(web.resolve("@tesseract.js-data/eng/package.json"));
const target = fileURLToPath(new URL("../public/ocr", import.meta.url));

mkdirSync(target, { recursive: true });
cpSync(join(reader, "dist/worker.min.js"), join(target, "worker.min.js"));
cpSync(join(english, "4.0.0_best_int/eng.traineddata.gz"), join(target, "eng.traineddata.gz"));
// The browser picks the fastest of these that it supports.
for (const kind of ["-relaxedsimd", "-simd", ""]) {
  const file = `tesseract-core${kind}-lstm.wasm.js`;
  cpSync(join(engine, file), join(target, file));
}
