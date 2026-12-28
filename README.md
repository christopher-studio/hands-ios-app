# HANDS — standalone app (STUDIO app #3)

Capacitor (iOS-first) standalone app for the STUDIO **HANDS** sign-language
dictionary room. Built with the same pipeline as the MEDICINE app
(お薬ガイド): the app package bundles a snapshot of the website room,
rewritten by the standalone transform; it is not a remote-URL wrapper
and works fully offline (the VIDEOS section's YouTube thumbnails and
playback remain online features, as on the website).

- appId: `io.github.christopherstudio.hands` (draft — see DECISIONS)
- iOS floor: 16.0 (draft)
- Project docs (decisions, data audit, store prep, record):
  `~/workspace/hands-app-2026-12-27/` (DECISIONS.md is the authority;
  9 items are still open decisions, implemented here as drafts)

## Rebuild the web bundle

```sh
# 1. Regenerate the file list from a site snapshot tree
#    (a directory containing signs/ and shared/):
node tools/build-bundle-list.cjs --site <path-to-site-tree>

# 2. Assemble www/ (copy + size-verify + standalone transform
#    + native-shell injection):
node tools/assemble.cjs --site <path-to-site-tree>

# 3. Refresh the committed iOS web assets:
npm install
npx cap sync ios
```

## Builds

- **Codemagic** `ios-unsigned` (codemagic.yaml): push to `main` on the
  GitHub repo once it exists and is connected to Codemagic.
- **GitHub Actions** `.github/workflows/ios-build.yml`: same unsigned
  build, `workflow_dispatch` or push to `main`.

Signing, TestFlight and App Store Connect registration are a separate
lane and are intentionally not wired here yet.
