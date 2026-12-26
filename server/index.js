// The game server: the built game over HTTP and online sessions over a WebSocket, on one port.

import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { SOCKET_PATH } from '../src/shared/protocol.js';
import { Rooms } from './rooms.js';
import { createStaticHandler } from './static.js';

const DEFAULT_PORT = 8787;
const MAX_MESSAGE_BYTES = 4096;
const HEARTBEAT_MS = 20_000;

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.env.PORT) || DEFAULT_PORT;

const server = createServer(createStaticHandler(root));
const sockets = new WebSocketServer({ server, path: SOCKET_PATH, maxPayload: MAX_MESSAGE_BYTES });
const rooms = new Rooms();

sockets.on('connection', (socket) => {
  socket.isAlive = true;
  socket.on('pong', () => {
    socket.isAlive = true;
  });
  socket.on('error', (error) => console.warn(`Connection error: ${error.message}`));
  rooms.connect(socket);
});

// A connection that silently died would otherwise leave a frozen skater on the spot.
setInterval(() => {
  for (const socket of sockets.clients) {
    if (!socket.isAlive) {
      socket.terminate();
      continue;
    }
    socket.isAlive = false;
    socket.ping();
  }
}, HEARTBEAT_MS);

server.listen(port, () => console.log(`Spotti is running at http://localhost:${port}`));
