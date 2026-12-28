#!/usr/bin/env node
/**
 * standalone-transform.cjs — rewrite the bundled website snapshot into
 * the standalone HANDS app's www/ tree. The live website is never
 * modified; this runs on the copies inside the app repo only.
 *
 * Transforms (per STANDALONE-INVENTORY.md / DECISIONS.md drafts):
 *
 * signs/index.html (the app home):
 *   1. BGM-SNIPPET block removed (DECISIONS §2-13 draft: BGM is a site
 *      chrome feature; the portal-bgm/ library is not bundled).
 *   2. STUDIO-ACCOUNT-SNIPPET block removed — this is also the Firebase
 *      cut: the account sync (Firebase Realtime Database /players/ and
 *      /sync/) lives entirely inside that block, and every caller of
 *      its helpers is inside it too (DECISIONS §2-11 draft: v1 keeps
 *      on-device storage only). HANDS' own features (my-list etc.) use
 *      localStorage and are untouched.
 *   3. <script src="../shared/app-install.js"> removed (the site
 *      app-install banner is meaningless inside the app).
 *   4. Portal back button (#studio-back-btn) removed — this page IS
 *      the app home (same treatment as the MEDICINE app).
 *   5. Footer signature links (STUDIO/FILM/ANIME/SOUND/BRAIN) replaced
 *      with a single HANDS home link.
 *   6. <link rel="manifest"> removed (Capacitor supplies the app
 *      manifest; the PWA manifest file is not bundled).
 *
 * signs/relay.html (bundled sub-page):
 *   1. BGM-SNIPPET block removed (same as above).
 *   2. Back-button label "STUDIO" -> "HANDS": the button still returns
 *      to the app home (its href is recomputed by the page's own
 *      LANG-SNIPPET script and lands on the www root, whose index.html
 *      redirects to the HANDS home), so the label must name the place
 *      it actually goes.
 *
 * signs/hands-works.js:
 *   1. Cross-room chips (../comics/?card=…, ../anime/?card=…) become
 *      plain <span class="hw-chip"> labels — the rooms do not exist
 *      inside the app, so the link must not pretend to go anywhere.
 *      The evidence/source links in the same cards stay: they are
 *      citations, opened externally, like the VIDEOS YouTube links.
 *
 * Every transform asserts its marker exists before cutting and the
 * module verifies afterwards that no forbidden reference survives.
 * Site drift fails loudly instead of shipping a half-transformed page.
 */
const fs = require('fs');
const path = require('path');

function mustContain(src, marker, what) {
  if (!src.includes(marker)) {
    throw new Error('transform: marker not found (' + what + '): ' + marker.slice(0, 80));
  }
}

function cutBlock(src, startMarker, endMarker, what, endInclusive) {
  const a = src.indexOf(startMarker);
  if (a < 0) throw new Error('transform: block start not found (' + what + ')');
  const b0 = src.indexOf(endMarker, a);
  if (b0 < 0) throw new Error('transform: block end not found (' + what + ')');
  const b = endInclusive ? b0 + endMarker.length : b0;
  return src.slice(0, a) + src.slice(b);
}

// The BGM block has no closing comment marker; it ends with the first
// </script> after its opening comment (its style closes with </style>,
// which does not collide).
function cutBgm(src, what) {
  mustContain(src, '<!-- BGM-SNIPPET', what);
  return cutBlock(src, '<!-- BGM-SNIPPET', '</script>', what, true);
}

function transformIndex(html) {
  let s = html;
  s = cutBgm(s, 'index BGM');
  s = cutBlock(
    s,
    '<!-- STUDIO-ACCOUNT-SNIPPET',
    '<!-- /STUDIO-ACCOUNT-SNIPPET v1.1 -->',
    'index account/Firebase',
    true
  );
  mustContain(s, '<script src="../shared/app-install.js"></script>', 'index app-install');
  s = s.replace('<script src="../shared/app-install.js"></script>', '');
  // Portal back button: <a id="studio-back-btn" …> … </a>
  const a = s.indexOf('<a id="studio-back-btn"');
  if (a < 0) throw new Error('transform: back button not found (index)');
  const b = s.indexOf('</a>', a);
  if (b < 0) throw new Error('transform: back button end not found (index)');
  s = s.slice(0, a) + s.slice(b + '</a>'.length);
  // Footer signature links -> single app-home link.
  const nav =
    '<nav class="sf-links"><a href="../">STUDIO</a><a href="../film/">FILM</a>' +
    '<a href="../anime/">ANIME</a><a href="../sound/">SOUND</a><a href="../brain/">BRAIN</a></nav>';
  mustContain(s, nav, 'index footer links');
  s = s.replace(nav, '<nav class="sf-links"><a href="./">HANDS</a></nav>');
  mustContain(s, '<link rel="manifest" href="manifest.webmanifest">', 'index manifest link');
  s = s.replace('<link rel="manifest" href="manifest.webmanifest">', '');
  return s;
}

function transformRelay(html) {
  let s = html;
  s = cutBgm(s, 'relay BGM');
  mustContain(s, '<span class="sl-back-name">STUDIO</span>', 'relay back label');
  s = s.replace('<span class="sl-back-name">STUDIO</span>', '<span class="sl-back-name">HANDS</span>');
  return s;
}

function transformWorksJs(js) {
  // The file header describes the website's cross-room deep links; in
  // the app those links become plain labels (below), so the header is
  // annotated to match the shipped behavior.
  js = js.replace(
    'COMICS room (../comics/?card=i<n>) — and ANIME (../anime/?card=w<n>)\n   when a work actually exists there.',
    'COMICS and ANIME rooms when a work actually exists there.\n   (Standalone app: those rooms are not in the package, so the chips\n   render as plain labels instead of links.)'
  );
  const lines = js.split('\n');
  let touched = 0;
  const out = lines.map((line) => {
    if (line.includes('hw-chip') && (line.includes('../comics/') || line.includes('../anime/'))) {
      touched++;
      return line
        .replace(/<a class="hw-chip" href="[^"]*"[^>]*>/, '<span class="hw-chip">')
        .replace(/<\/a>(\s*";?\s*)$/, '</span>$1')
        .replace('</a>"', '</span>"');
    }
    return line;
  });
  if (touched !== 2) {
    throw new Error('transform: expected 2 hw-chip lines in hands-works.js, got ' + touched);
  }
  return out.join('\n');
}

const FORBIDDEN = [
  'firebaseio.com',
  'portal-bgm',
  'app-install.js',
  'manifest.webmanifest',
  'href="../anime',
  'href="../brain',
  'href="../film',
  'href="../sound',
  'href="../comics',
  '../anime/?card',
  '../comics/?card',
];

function verifyTree(wwwDir) {
  const problems = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (/\.(html|js|css)$/i.test(entry.name)) {
        const text = fs.readFileSync(p, 'utf8');
        for (const bad of FORBIDDEN) {
          if (text.includes(bad)) {
            problems.push(path.relative(wwwDir, p) + ' still contains: ' + bad);
          }
        }
      }
    }
  })(wwwDir);
  const indexHtml = fs.readFileSync(path.join(wwwDir, 'signs', 'index.html'), 'utf8');
  if (indexHtml.includes('id="studio-back-btn"')) {
    // The CSS rules for the button may remain (inert); the element must not.
    if (/<a id="studio-back-btn"/.test(indexHtml)) {
      problems.push('signs/index.html still contains the back-button element');
    }
  }
  if (indexHtml.includes('STUDIO-ACCOUNT-SNIPPET') || indexHtml.includes('getPlayer')) {
    problems.push('signs/index.html still contains account-sync code');
  }
  return problems;
}

function applyStandaloneTransform(wwwDir) {
  const indexPath = path.join(wwwDir, 'signs', 'index.html');
  fs.writeFileSync(indexPath, transformIndex(fs.readFileSync(indexPath, 'utf8')));
  const relayPath = path.join(wwwDir, 'signs', 'relay.html');
  fs.writeFileSync(relayPath, transformRelay(fs.readFileSync(relayPath, 'utf8')));
  const worksPath = path.join(wwwDir, 'signs', 'hands-works.js');
  fs.writeFileSync(worksPath, transformWorksJs(fs.readFileSync(worksPath, 'utf8')));
  const problems = verifyTree(wwwDir);
  if (problems.length) {
    throw new Error('transform verification failed:\n  ' + problems.join('\n  '));
  }
  console.log('standalone transform: OK (cross-room links, portal return, BGM, app-install, Firebase sync removed)');
}

module.exports = { applyStandaloneTransform };

if (require.main === module) {
  const i = process.argv.indexOf('--www');
  const wwwDir = i >= 0 ? process.argv[i + 1] : null;
  if (!wwwDir) {
    console.error('usage: node tools/standalone-transform.cjs --www <www-dir>');
    process.exit(2);
  }
  applyStandaloneTransform(path.resolve(wwwDir));
}
