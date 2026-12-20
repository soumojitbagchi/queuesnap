import { copyFile, mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const packagePath = require.resolve("maplibre-gl/package.json");
const { version } = JSON.parse(await readFile(packagePath, "utf8"));
const source = path.join(path.dirname(packagePath), "dist");
const destination = path.join(process.cwd(), "public", "vendor", "maplibre-gl", version);
await mkdir(destination, { recursive: true });
for (const name of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  await copyFile(path.join(source, name), path.join(destination, name));
}
console.log(`Prepared MapLibre ${version} worker assets.`);
