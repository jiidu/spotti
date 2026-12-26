import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import { Rooms } from '../server/rooms.js';
import { resolveFile } from '../server/static.js';
import { FRAME_BYTES } from '../src/shared/frame.js';
import { DEFAULT_LOOK } from '../src/shared/gear.js';
import { ID_BYTES, MAX_PLAYERS_PER_ROOM } from '../src/shared/protocol.js';

class FakeSocket extends EventEmitter {
  readyState = 1;
  bufferedAmount = 0;
  sent = [];

  send(data) {
    this.sent.push(typeof data === 'string' ? JSON.parse(data) : data);
  }

  say(message) {
    this.emit('message', Buffer.from(JSON.stringify(message)), false);
  }
}

function joinRoom(rooms, room = 'SPOT1', look = DEFAULT_LOOK) {
  const socket = new FakeSocket();
  rooms.connect(socket);
  socket.say({ type: 'join', room, look });
  return socket;
}

test('players in the same room meet and others do not', () => {
  const rooms = new Rooms();
  const first = joinRoom(rooms, 'spot1');
  const second = joinRoom(rooms, 'SPOT1');
  const elsewhere = joinRoom(rooms, 'OTHER');
  assert.equal(second.sent[0].players.length, 1);
  assert.equal(first.sent.at(-1).type, 'joined');
  assert.equal(elsewhere.sent.length, 1);

  second.emit('close');
  assert.equal(first.sent.at(-1).type, 'left');
});

test('a pose is passed on with the id of its sender', () => {
  const rooms = new Rooms();
  const first = joinRoom(rooms);
  const second = joinRoom(rooms);
  first.emit('message', Buffer.alloc(FRAME_BYTES, 7), true);
  const packet = second.sent.at(-1);
  assert.equal(packet.length, ID_BYTES + FRAME_BYTES);
  assert.equal(packet.readUInt16LE(0), first.sent[0].id);
});

test('poses of a wrong size and broken messages are dropped', () => {
  const rooms = new Rooms();
  const first = joinRoom(rooms);
  const second = joinRoom(rooms);
  const before = second.sent.length;
  first.emit('message', Buffer.alloc(FRAME_BYTES + 1), true);
  first.emit('message', Buffer.from('{oops'), false);
  first.emit('message', Buffer.from('null'), false);
  assert.equal(second.sent.length, before);
});

test('looks and results are cleaned before they are passed on', () => {
  const rooms = new Rooms();
  const first = joinRoom(rooms);
  const second = joinRoom(rooms, 'SPOT1', { name: 'x'.repeat(500), deck: '<b>' });
  assert.equal(first.sent.at(-1).look.deck, DEFAULT_LOOK.deck);
  second.say({ type: 'result', landed: true, trick: 'k'.repeat(5000), score: 1e99 });
  const result = first.sent.at(-1);
  assert.ok(result.trick.length <= 120);
  assert.equal(result.score, 1_000_000);
});

test('a full room and a bad room code are refused', () => {
  const rooms = new Rooms();
  for (let i = 0; i < MAX_PLAYERS_PER_ROOM; i++) joinRoom(rooms);
  assert.deepEqual(joinRoom(rooms).sent, [{ type: 'error', reason: 'full' }]);
  assert.deepEqual(joinRoom(rooms, '!').sent, [{ type: 'error', reason: 'badRoom' }]);
});

test('a flood of messages is cut off', () => {
  const rooms = new Rooms(() => 0);
  const first = joinRoom(rooms);
  const second = joinRoom(rooms);
  for (let i = 0; i < 1000; i++) first.emit('message', Buffer.alloc(FRAME_BYTES), true);
  assert.ok(second.sent.length < 100);
});

test('static files cannot be read from outside the root', () => {
  assert.equal(resolveFile('/srv/dist', '/'), '/srv/dist/index.html');
  assert.equal(resolveFile('/srv/dist', '/assets/a.js'), '/srv/dist/assets/a.js');
  assert.equal(resolveFile('/srv/dist', '/%2e%2e%2fpackage.json'), null);
  assert.equal(resolveFile('/srv/dist', '/%'), null);
});
