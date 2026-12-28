#!/usr/bin/env node
/**
 * build-bundle-list.cjs — (re)generate bundle/bundle-files.json from a
 * snapshot tree of the live STUDIO website (the tree must contain
 * signs/ and shared/ at its root).
 *
 * The include list is explicit: exactly the files the standalone HANDS
 * app ships. Deliberately NOT included:
 *   - signs/manifest.webmanifest  (PWA manifest; Capacitor replaces it)
 *   - shared/app-install.js       (site app-install banner; meaningless
 *                                  inside the app, and its <script> tag
 *                                  is removed by the transform)
 *   - portal-bgm/                 (site BGM library; DECISIONS §2-13
 *                                  draft removes BGM from the app)
 *
 * Usage:
 *   node tools/build-bundle-list.cjs --site <path-to-site-tree>
 * Exit code 0 = list written; 2 = a listed file is missing.
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const i = process.argv.indexOf('--site');
const siteDir = i >= 0 ? process.argv[i + 1] : null;
if (!siteDir) {
  console.error('error: --site <path-to-site-tree> is required');
  process.exit(2);
}
const siteRoot = path.resolve(siteDir);

const INCLUDE = [
  'signs/index.html',
  'signs/relay.html',
  'signs/signs-dual.js',
  'signs/elements-addon.js',
  'signs/elements-addon.css',
  'signs/gesture-media.js',
  'signs/hands-works.js',
  'signs/hands-works-data.js',
  'signs/signs-i18n-de.js',
  'signs/signs-i18n-es.js',
  'signs/signs-i18n-fr.js',
  'signs/signs-i18n-it.js',
  'signs/signs-i18n-ko.js',
  'signs/signs-i18n-pt.js',
  'signs/signs-i18n-zh.js',
  'signs/signs-i18n-zht.js',
  'signs/icon-192.png',
  'signs/icon-512.png',
  'signs/apple-touch-icon.png',
  'shared/fullscreen-guard.js',
  'shared/poster-viewer.js',
];

// GESTURES media (gesture-media.js references gimg/<id>.webp and
// gimg/<id>-anim.webp for 14 ids) — picked up from the tree so a new
// gesture added on the site flows into the list on the next rebuild.
const gimgDir = path.join(siteRoot, 'signs', 'gimg');
if (fs.existsSync(gimgDir)) {
  for (const name of fs.readdirSync(gimgDir).sort()) {
    if (/\.webp$/i.test(name)) INCLUDE.push('signs/gimg/' + name);
  }
}

const out = [];
let total = 0;
for (const rel of INCLUDE) {
  const p = path.join(siteRoot, rel);
  if (!fs.existsSync(p)) {
    console.error('error: listed file missing from site tree: ' + rel);
    process.exit(2);
  }
  const bytes = fs.statSync(p).size;
  out.push({ path: rel, bytes });
  total += bytes;
}
fs.writeFileSync(
  path.join(root, 'bundle', 'bundle-files.json'),
  JSON.stringify(out, null, 1) + '\n'
);
console.log('bundle-files.json: ' + out.length + ' files, ' + total + ' bytes');
