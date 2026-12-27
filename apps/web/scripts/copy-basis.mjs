// Copies the KTX2 texture transcoder that ships with three.js to where the browser can fetch it.
import { cpSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const three = dirname(dirname(fileURLToPath(import.meta.resolve("three"))));
const target = fileURLToPath(new URL("../public/basis", import.meta.url));
cpSync(join(three, "examples/jsm/libs/basis"), target, { recursive: true });
