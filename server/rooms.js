// Rooms of players on the same spot. The server does not simulate anything: every browser skates
// its own skater and the server passes the messages on after checking them.

import { FRAME_BYTES } from '../src/shared/frame.js';
import { cleanText, sanitizeLook } from '../src/shared/gear.js';
import {
  ID_BYTES,
  MAX_PLAYERS_PER_ROOM,
  MAX_TRICK_NAME_LENGTH,
  normalizeRoomCode,
} from '../src/shared/protocol.js';

const MAX_ROOMS = 500;
const MAX_ID = 0xffff;
const MAX_SCORE = 1_000_000;
// Twenty poses a second plus the odd other message, with room for bursts.
const MESSAGES_PER_SECOND = 40;
const MESSAGE_BURST = 80;
// A socket that has this much unsent data waiting misses poses instead of growing the queue.
const MAX_BUFFERED_BYTES = 64 * 1024;
const SOCKET_OPEN = 1;

export class Rooms {
  constructor(now = Date.now) {
    this.now = now;
    this.rooms = new Map();
    this.lastId = 0;
  }

  /** Starts listening to a new connection. The player is in no room until a join message. */
  connect(socket) {
    const player = {
      socket,
      id: null,
      room: null,
      look: null,
      allowance: MESSAGE_BURST,
      allowanceTime: this.now(),
    };
    socket.on('message', (data, isBinary) => this.receive(player, data, isBinary));
    socket.on('close', () => this.leave(player));
    return player;
  }

  receive(player, data, isBinary) {
    if (!this.takeAllowance(player)) return;
    if (isBinary) {
      this.relayPose(player, data);
      return;
    }
    let message;
    try {
      message = JSON.parse(data.toString());
    } catch {
      return; // Not from our client; there is nobody to tell.
    }
    if (message?.type === 'join') this.join(player, message);
    else if (message?.type === 'look') this.changeLook(player, message);
    else if (message?.type === 'result') this.relayResult(player, message);
  }

  takeAllowance(player) {
    const now = this.now();
    const refill = ((now - player.allowanceTime) / 1000) * MESSAGES_PER_SECOND;
    player.allowance = Math.min(MESSAGE_BURST, player.allowance + refill);
    player.allowanceTime = now;
    if (player.allowance < 1) return false;
    player.allowance -= 1;
    return true;
  }

  join(player, message) {
    if (player.room) return;
    const code = normalizeRoomCode(message.room);
    if (!code) {
      send(player, { type: 'error', reason: 'badRoom' });
      return;
    }
    const members = this.rooms.get(code) ?? new Map();
    const isFull = members.size >= MAX_PLAYERS_PER_ROOM;
    const isServerFull = members.size === 0 && this.rooms.size >= MAX_ROOMS;
    if (isFull || isServerFull) {
      send(player, { type: 'error', reason: 'full' });
      return;
    }

    player.id = this.nextId();
    player.room = code;
    player.look = sanitizeLook(message.look);
    const others = [...members.values()].map(({ id, look }) => ({ id, look }));
    members.set(player.id, player);
    this.rooms.set(code, members);
    send(player, { type: 'welcome', id: player.id, room: code, players: others });
    this.broadcast(player, { type: 'joined', id: player.id, look: player.look });
  }

  nextId() {
    const isTaken = (id) => [...this.rooms.values()].some((members) => members.has(id));
    do {
      this.lastId = (this.lastId % MAX_ID) + 1;
    } while (isTaken(this.lastId));
    return this.lastId;
  }

  leave(player) {
    const members = this.rooms.get(player.room);
    if (!members) return;
    this.broadcast(player, { type: 'left', id: player.id });
    members.delete(player.id);
    if (members.size === 0) this.rooms.delete(player.room);
    player.room = null;
  }

  changeLook(player, message) {
    if (!player.room) return;
    player.look = sanitizeLook(message.look);
    this.broadcast(player, { type: 'look', id: player.id, look: player.look });
  }

  relayResult(player, message) {
    const score = Number.isFinite(message.score) ? Math.round(message.score) : 0;
    this.broadcast(player, {
      type: 'result',
      id: player.id,
      landed: message.landed === true,
      trick: cleanText(message.trick, MAX_TRICK_NAME_LENGTH),
      score: Math.max(0, Math.min(MAX_SCORE, score)),
    });
  }

  relayPose(player, data) {
    if (!player.room || data.length !== FRAME_BYTES) return;
    const packet = Buffer.alloc(ID_BYTES + FRAME_BYTES);
    packet.writeUInt16LE(player.id, 0);
    data.copy(packet, ID_BYTES);
    for (const { socket } of this.othersOf(player)) {
      if (socket.bufferedAmount < MAX_BUFFERED_BYTES) socket.send(packet);
    }
  }

  broadcast(player, message) {
    for (const other of this.othersOf(player)) send(other, message);
  }

  othersOf(player) {
    const members = this.rooms.get(player.room)?.values() ?? [];
    return [...members].filter(
      (other) => other !== player && other.socket.readyState === SOCKET_OPEN,
    );
  }
}

function send({ socket }, message) {
  if (socket.readyState === SOCKET_OPEN) socket.send(JSON.stringify(message));
}
