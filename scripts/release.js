/**
 * Cola — release packager.
 * Usage: npm run release
 * Reads the version from manifest.json and creates cola-<version>.zip
 * with only the files Chrome needs (no docs, tests, sources or OS junk).
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

// Explicit allowlist: everything Chrome loads (manifest + service worker +
// content scripts + pop-out Library + fonts + icons). content-main.js is
// injected at runtime via chrome.runtime.getURL, so it must ship too.
const FILES = [
  "manifest.json",
  "popout/popout.html",
  "popout/popout.css",
  "popout/popout.js",
  "scripts/background.js",
  "scripts/tab-binding.js",
  "scripts/branding.js",
  "scripts/page.js",
  "scripts/person.js",
  "scripts/content.js",
  "scripts/content-main.js",
  "scripts/bulk-inactivate.js",
  "scripts/dock.js",
  "scripts/floating-toolbar.css",
  "scripts/bulk-inactivate.css",
  "scripts/dock.css",
  "icons/icon-16.png",
  "icons/icon-48.png",
  "icons/icon-128.png",
  ...fs.readdirSync(path.join(ROOT, "fonts")).map((f) => `fonts/${f}`),
];

for (const f of FILES) {
  if (!fs.existsSync(path.join(ROOT, f))) {
    console.error(`release: missing required file: ${f}`);
    process.exit(1);
  }
}

const { version } = JSON.parse(
  fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8")
);
const out = path.join(ROOT, `cola-${version}.zip`);
if (fs.existsSync(out)) fs.unlinkSync(out);

execFileSync("zip", ["-X", "-q", "-r", out, ...FILES], { cwd: ROOT });

const kb = (fs.statSync(out).size / 1024).toFixed(0);
console.log(`release: ${path.basename(out)} (${FILES.length} files, ${kb} KB)`);
