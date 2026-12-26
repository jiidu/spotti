import { defineConfig } from 'vite';
import { SOCKET_PATH } from './src/shared/protocol.js';

const GAME_SERVER = 'ws://localhost:8787';

export default defineConfig({
  server: {
    // In development the page comes from Vite and online sessions from `npm run server`.
    proxy: { [SOCKET_PATH]: { target: GAME_SERVER, ws: true } },
  },
  build: {
    // Three.js alone is over the default warning limit.
    chunkSizeWarningLimit: 900,
  },
});
