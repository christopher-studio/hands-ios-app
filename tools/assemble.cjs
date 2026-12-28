#!/usr/bin/env node
/**
 * assemble.cjs — build the HANDS app's www/ web assets from a snapshot
 * tree of the STUDIO website (a directory containing signs/ and
 * shared/, e.g. a checkout of christopher-studio.github.io or the
 * live-fetch snapshot kept with this project).
 *
 * The app repo does NOT contain the site snapshot. bundle/
 * bundle-files.json lists exactly which site files belong in the app,
 * and this script copies those files out of the site tree, verifying
 * every file's byte size against the list. Site drift fails loudly.
 *
 * After copying, the app-side layers are applied — the live website
 * is never modified:
 *   1. Bundle additions (bundle/additions/): the www root index.html
 *      that redirects to the HANDS home (signs/index.html).
 *   2. The standalone transform (tools/standalone-transform.cjs):
 *      cross-room links removed, portal return removed from the home
 *      page, BGM and app-install banner removed, and the Firebase
 *      account-sync block cut (on-device storage only).
 *   3. The native shell (native/native-shell.js) injected into every
 *      HTML page.
 *
 * Usage:
 *   node tools/assemble.cjs --site <path-to-site-tree> [--out <dir>]
 * Defaults: --out <repo-root>/www
 * Exit code 0 = every listed file copied and size-verified, all
 * app-side layers applied and verified.
 */
const fs = require('fs');
const path = require('path');
const { applyStandaloneTransform } = require('./standalone-transform.cjs');
const { injectNativeShell } = require('./inject-native-shell.cjs');

const root = path.join(__dirname, '..');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const siteDir = arg('site', null);
const outDir = path.resolve(arg('out', path.join(root, 'www')));
const listFile = path.join(root, 'bundle', 'bundle-files.json');

if (!siteDir) {
  console.error('error: --site <path-to-site-tree> is required');
  process.exit(2);
}
const siteRoot = path.resolve(siteDir);
if (!fs.existsSync(siteRoot) || !fs.statSync(siteRoot).isDirectory()) {
  console.error('error: site tree not found: ' + siteRoot);
  process.exit(2);
}

const list = JSON.parse(fs.readFileSync(listFile, 'utf8'));

// Fresh www/ (keep nothing from a previous assembly).
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

let copied = 0;
let totalBytes = 0;
for (const entry of list) {
  const src = path.join(siteRoot, entry.path);
  if (!fs.existsSync(src)) {
    console.error('error: listed file missing from site tree: ' + entry.path);
    process.exit(2);
  }
  const size = fs.statSync(src).size;
  if (size !== entry.bytes) {
    console.error(
      'error: size drift for ' + entry.path + ': list=' + entry.bytes + ' actual=' + size
    );
    process.exit(2);
  }
  const dst = path.join(outDir, entry.path);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  copied++;
  totalBytes += size;
}
console.log('copied ' + copied + ' site files (' + totalBytes + ' bytes), sizes verified');

// Bundle additions (app-only files committed in this repo).
const additionsDir = path.join(root, 'bundle', 'additions');
(function copyAdditions(dir, rel) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    const r = rel ? rel + '/' + entry.name : entry.name;
    if (entry.isDirectory()) copyAdditions(p, r);
    else {
      const dst = path.join(outDir, r);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(p, dst);
      console.log('addition: ' + r);
    }
  }
})(additionsDir, '');

applyStandaloneTransform(outDir);
injectNativeShell(outDir, path.join(root, 'native', 'native-shell.js'));
console.log('assemble: OK -> ' + outDir);
