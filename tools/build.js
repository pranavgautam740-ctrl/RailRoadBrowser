import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";

const publicFiles = [
  "icons.js",
  "index.html",
  "main.js",
  "map.js",
  "mark.svg",
  "operations.js",
  "panels.js",
  "ui.js",
  "dialogs.js",
  "scenery.js",
  "sim.js",
  "storage.js",
  "style.css",
  "validate.js",
  "track.js",
  "valley.js",
  "valley-art.js",
  "world.js",
];
const assets = new Map();
function inspect(dir, expected) {
  if (!lstatSync(dir).isDirectory())
    throw Error("Expected a directory at " + dir);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !expected.includes(entry.name))
      throw Error(
        "Review unexpected entry before release: " + dir + "/" + entry.name,
      );
  }
}

inspect("web", publicFiles);
for (const name of publicFiles)
  assets.set(name, readFileSync("web/" + name, "utf8"));
const entry = assets.get("main.js");
const marker = /\/\*\s*SW\s*\*\//g;
if (entry.match(marker)?.length !== 1)
  throw Error("Missing unique service worker marker");
assets.set(
  "main.js",
  entry.replace(
    marker,
    `
if (isSecureContext && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("./sw.js", import.meta.url))
    .catch(() => console.warn("Offline play is unavailable in this browser."));
}
`,
  ),
);

const files = {};
for (const [name, content] of assets) {
  files[name] =
    "sha256-" + createHash("sha256").update(content).digest("base64");
}
const worker = readFileSync("tools/offline.js", "utf8");
const manifest = JSON.stringify(files);
const revision = createHash("sha256")
  .update(manifest)
  .update(worker)
  .digest("hex");
assets.set(
  "sw.js",
  `const files=${manifest}, revision="${revision}";\n${worker}`,
);
assets.set("LICENSE", readFileSync("LICENSE", "utf8"));
assets.set(".nojekyll", "");
for (const [name, content] of assets) {
  if (name.endsWith(".js"))
    execFileSync(process.execPath, ["--input-type=module", "--check"], {
      input: content,
    });
}

mkdirSync("dist", { recursive: true });
inspect("dist", [...assets.keys()]);
for (const [name, content] of assets) {
  writeFileSync("dist/" + name, content);
  console.log(name, Buffer.byteLength(content), "bytes");
}
