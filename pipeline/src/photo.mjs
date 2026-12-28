// npm run photo -- [product id]    Every product with a file in assets/raw, unless one is named.
// assets/raw/<id>.*  ->  apps/web/public/models/<id>/photo.webp
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const BLENDER = process.env.BLENDER_PATH ?? "C:/Program Files/Blender Foundation/Blender 4.3/blender.exe";

/** Takes the picture shown in the catalogue. */
export async function photograph(id, source) {
  const work = join(ROOT, "assets/build", id);
  const published = join(ROOT, "apps/web/public/models", id);
  for (const folder of [work, published]) mkdirSync(folder, { recursive: true });
  const png = join(work, "photo.png");
  const script = join(ROOT, "pipeline/blender/photo.py");
  const result = spawnSync(BLENDER, ["--background", "--factory-startup", "--python-exit-code", "1", "--python", script, "--", source, png], { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Blender failed:\n${result.stdout}\n${result.stderr}`);
  await sharp(png).webp({ quality: 84, alphaQuality: 90 }).toFile(join(published, "photo.webp"));
  console.log(`photo.webp: ${id}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const products = JSON.parse(readFileSync(createRequire(import.meta.url).resolve("@alcove/core/products.json"), "utf8"));
  const wanted = products.map((p) => p.id).filter((id) => !process.argv[2] || id === process.argv[2]);
  if (wanted.length === 0) throw new Error(`Usage: npm run photo -- [${products.map((p) => p.id).join("|")}]`);
  for (const id of wanted) {
    const source = ["glb", "gltf", "fbx", "obj", "blend"].map((e) => join(ROOT, "assets/raw", `${id}.${e}`)).find(existsSync);
    if (source) await photograph(id, source);
    else console.log(`No file for ${id} in assets/raw`);
  }
}
