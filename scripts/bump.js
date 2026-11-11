#!/usr/bin/env node
'use strict';
/**
 * Cola — version bump helper (patch only).
 * Usage: node scripts/bump.js <newVersion>
 * Writes the version into manifest.json, package.json and the README title,
 * keeping the three in lockstep (release.js reads manifest.json).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const next = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(next || '')) {
  console.error('usage: node scripts/bump.js <major.minor.patch>');
  process.exit(1);
}

function setJsonVersion(file) {
  const p = path.join(ROOT, file);
  const raw = fs.readFileSync(p, 'utf8');
  const out = raw.replace(/("version"\s*:\s*)"[^"]*"/, `$1"${next}"`);
  fs.writeFileSync(p, out);
  console.log(`${file}: -> ${next}`);
}

setJsonVersion('manifest.json');
setJsonVersion('package.json');

// README: title + "current release" callouts.
const readmePath = path.join(ROOT, 'README.md');
let readme = fs.readFileSync(readmePath, 'utf8');
readme = readme.replace(/^# Cola \(v[\d.]+\)/m, `# Cola (v${next})`);
readme = readme.replace(/The current release is \*\*[\d.]+\*\*/g, `The current release is **${next}**`);
fs.writeFileSync(readmePath, readme);
console.log(`README.md: title + current-release -> ${next}`);
