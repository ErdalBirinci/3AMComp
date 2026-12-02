/* Copies the public files into dist/ for deployment. The game itself has no
   build step; this exists only so the upload contains nothing but runtime files. */
import { cp, mkdir, rm, readdir } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const dist = new URL("../dist/", import.meta.url);

const FILES = [
  "index.html",
  "styles.css",
  "app.js",
  "game.js",
  "data.js",
  "manifest.webmanifest",
  "sw.js",
  "print.html",
  "print.css",
  "print.js",
  "icons",
];

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

for (const name of FILES) {
  await cp(new URL(name, root), new URL(name, dist), { recursive: true });
}

const built = (await readdir(dist)).sort();
console.log("dist/:", built.join(", "));
console.log("icons/:", (await readdir(new URL("icons", dist))).sort().join(", "));
console.log("source:", join(root.pathname));
