// npm run model -- <product id>
// assets/raw/<id>.<glb|gltf|fbx|obj|blend>  ->  apps/web/public/models/<id>/{light,full}.glb and model.usdz
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO, getBounds } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplify, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const require = createRequire(import.meta.url);
const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const BLENDER = process.env.BLENDER_PATH ?? "C:/Program Files/Blender Foundation/Blender 4.3/blender.exe";
const TOLERANCE_MM = 10;
const LEVELS = {
  light: { triangles: 5_000, bytes: 500_000, error: 0.02 },
  full: { triangles: 50_000, bytes: 3_000_000, error: 0.001 },
};

function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed:\n${result.stdout}\n${result.stderr}`);
}

function triangleCount(document) {
  let total = 0;
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      total += (primitive.getIndices() ?? primitive.getAttribute("POSITION")).getCount() / 3;
    }
  }
  return total;
}

function checkSize(document, stated) {
  const { min, max } = getBounds(document.getRoot().listScenes()[0]);
  const actual = { width: max[0] - min[0], height: max[1] - min[1], depth: max[2] - min[2] };
  for (const [side, value] of Object.entries(actual)) {
    const mm = value * 1000;
    if (!(Math.abs(mm - stated[side]) <= TOLERANCE_MM)) {
      throw new Error(`${side} is ${mm.toFixed(0)} mm but the maker states ${stated[side]} mm. Not published.`);
    }
  }
}

const id = process.argv[2];
const products = JSON.parse(readFileSync(require.resolve("@alcove/core/products.json"), "utf8"));
const product = products.find((p) => p.id === id);
if (!product) throw new Error(`Usage: npm run model -- <${products.map((p) => p.id).join("|")}>`);
const source = ["glb", "gltf", "fbx", "obj", "blend"].map((e) => join(ROOT, "assets/raw", `${id}.${e}`)).find(existsSync);
if (!source) throw new Error(`No file for ${id} in assets/raw`);

const work = join(ROOT, "assets/build", id);
mkdirSync(work, { recursive: true });
let master = join(work, "master.glb");
// --python-exit-code makes a failing script fail the build; Blender exits 0 by default.
run(BLENDER, ["--background", "--factory-startup", "--python-exit-code", "1", "--python", join(ROOT, "pipeline/blender/prepare.py"), "--", source, work]);

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  "meshopt.decoder": MeshoptDecoder,
  "meshopt.encoder": MeshoptEncoder,
});
const original = await io.read(master);
checkSize(original, product.size);

if (original.getRoot().listTextures().length > 0) {
  // Needs KTX-Software on the PATH: https://github.com/KhronosGroup/KTX-Software/releases
  const cli = join(dirname(require.resolve("@gltf-transform/cli/package.json")), "bin/cli.js");
  const resized = join(work, "resized.glb");
  const compressed = join(work, "ktx2.glb");
  run(process.execPath, [cli, "resize", master, resized, "--width", "2048", "--height", "2048"]);
  run(process.execPath, [cli, "etc1s", resized, compressed]);
  master = compressed;
}

// Build and check every level before publishing any of them.
const built = [];
for (const [level, budget] of Object.entries(LEVELS)) {
  const document = await io.read(master);
  await document.transform(dedup(), weld());
  const ratio = Math.min(1, budget.triangles / triangleCount(document));
  if (ratio < 1) await document.transform(simplify({ simplifier: MeshoptSimplifier, ratio, error: budget.error }));
  await document.transform(prune(), meshopt({ encoder: MeshoptEncoder }));
  const file = join(work, `${level}.glb`);
  await io.write(file, document);

  const triangles = triangleCount(document);
  const { size } = statSync(file);
  if (triangles > budget.triangles || size > budget.bytes) {
    throw new Error(`${level} is over budget: ${triangles} triangles, ${size} bytes. Not published.`);
  }
  checkSize(await io.read(file), product.size);
  built.push(`${level}.glb`);
  console.log(`${level}: ${triangles} triangles, ${(size / 1000).toFixed(0)} KB`);
}

const published = join(ROOT, "apps/web/public/models", id);
mkdirSync(published, { recursive: true });
for (const file of [...built, "model.usdz"]) copyFileSync(join(work, file), join(published, file));
console.log(`Published to ${published}`);
if (!product.hasModel) console.log(`Set "hasModel": true for ${id} in packages/core/data/products.json to show it.`);
