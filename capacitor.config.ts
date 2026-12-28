import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'io.github.christopherstudio.hands',
  // Provisional name — the final app name is an open decision
  // (DECISIONS.md §1-1: 「HANDS 手話辞典」 / 「世界の手話 HANDS」).
  appName: 'HANDS',
  webDir: 'www',
  // Bundled-assets app: no server.url. The WebView serves the snapshot in
  // www/ from inside the app package, so the dictionary works fully
  // offline. (A remote-URL wrapper is deliberately NOT used — same
  // decision as the MEDICINE app.)
  ios: {
    // HANDS is a dark-surfaced room (bone on near-black); the chrome
    // colour matches the page background so no light band flashes.
    backgroundColor: '#0E0E12',
    contentInset: 'never',
    preferredContentMode: 'mobile',
    limitsNavigationsToAppBoundDomains: false,
  },
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      // The bundled www/native-shell.js hides the splash once the first
      // page has loaded, so the first paint is never covered longer than
      // needed and never flashes before it.
      launchAutoHide: false,
    },
  },
};

export default config;
