import { defineConfig } from 'vite';
import packageInfo from './package.json' with { type: 'json' };
import { seo } from './build/seo.js';
import { SOCKET_PATH } from './src/shared/protocol.js';

const GAME_SERVER = 'ws://localhost:8787';

export default defineConfig({
  // SITE_URL is the public address, such as https://example.org/, once there is one.
  plugins: [seo({ siteUrl: process.env.SITE_URL, version: packageInfo.version })],
  // The version is kept only in package.json, and the menu shows it.
  define: { 'import.meta.env.VITE_VERSION': JSON.stringify(packageInfo.version) },
  server: {
    // In development the page comes from Vite and online sessions from `npm run server`.
    proxy: { [SOCKET_PATH]: { target: GAME_SERVER, ws: true } },
  },
  build: {
    // The licences of the libraries in the bundle have to travel with it.
    license: { fileName: 'third-party-licenses.md' },
    // Three.js alone is over the default warning limit.
    chunkSizeWarningLimit: 900,
  },
});
