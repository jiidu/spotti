import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOT_NAMES, dressBot } from '../src/net/botLooks.js';
import { BotRoom } from '../src/net/botRoom.js';
import { FRAME_LENGTH } from '../src/shared/frame.js';
import { randomLook, sanitizeLook } from '../src/shared/gear.js';
import { Bot } from '../src/sim/bot.js';
import { skate } from './helpers.js';

/** A random source that gives the same numbers on every run (mulberry32). */
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

function skateAttempts(skill, count = 80) {
  const random = createRandom(7);
  return Array.from({ length: count }, (_, i) => {
    const lane = [-0.9, 2.4, -2.3, 3.4, -3.3][i % 5];
    const bot = new Bot({ skill, lane, random });
    bot.start();
    return skate((skater) => bot.keys(skater), { random, start: { x: -13.5, z: lane } });
  });
}
const landedShare = (skaters) =>
  skaters.filter(({ result }) => result.landed).length / skaters.length;

test('bots always finish, and a skilled one lands more often', () => {
  const [beginners, experts] = [skateAttempts(0.1), skateAttempts(0.95)];
  for (const skater of [...beginners, ...experts]) assert.ok(skater.isFinished);
  assert.ok(landedShare(beginners) > 0.3 && landedShare(beginners) < 0.8);
  assert.ok(landedShare(experts) > 0.85);
});

test('bots do many kinds of tricks', () => {
  const names = skateAttempts(0.95).flatMap(({ result }) => result.tricks);
  assert.ok(new Set(names).size > 25);
  for (const kind of [/slide/, /50-50|5-0|Nosegrind/, /180|360/, /flip/i, /Indy/]) {
    assert.ok(
      names.some((name) => kind.test(name)),
      String(kind),
    );
  }
});

/** Runs a room for a while without its timer; returns every message in order. */
function runRoom(seconds) {
  const messages = [];
  const types = ['welcome', 'joined', 'left', 'result', 'pose'];
  const handlers = Object.fromEntries(
    types.map((type) => [type, (...values) => messages.push({ type, values })]),
  );
  const room = new BotRoom(handlers, createRandom(3));
  room.open();
  room.close();
  const TICK = 0.05;
  for (let time = 0; time < seconds; time += TICK) room.update(TICK);
  return messages;
}

test('a room of bots tells the same things as the server', () => {
  const messages = runRoom(240);
  const valuesOf = (type) => messages.filter((m) => m.type === type).map((m) => m.values);
  const [[{ room, players }]] = valuesOf('welcome');
  assert.equal(room, null);
  const present = new Map(players.map(({ id, look }) => [id, look.name]));
  assert.equal(present.size, 3);

  for (const { type, values } of messages) {
    if (type === 'joined') {
      const [{ id, look }] = values;
      assert.ok(![...present.values()].includes(look.name), 'two bots with one name');
      present.set(id, look.name);
    } else if (type === 'left') assert.ok(present.delete(values[0].id));
    else if (type === 'result') assert.ok(present.has(values[0].id));
    else if (type === 'pose') {
      assert.ok(present.has(values[0]));
      assert.equal(values[1].length, FRAME_LENGTH);
    }
    assert.ok(present.size >= 2 && present.size <= 5);
  }
  assert.ok(valuesOf('joined').length > 0 && valuesOf('left').length > 0);
  assert.ok(valuesOf('result').length > 20);
  assert.ok(valuesOf('result').some(([{ landed }]) => landed));
  assert.ok(valuesOf('result').some(([{ landed }]) => !landed));
});

test('a bot with a look of its own wears it on every visit, and the rest varies', () => {
  const visits = Array.from({ length: 10 }, () => dressBot(randomLook('Rodney')));
  for (const look of visits) {
    assert.equal(look.top, 'tshirt');
    assert.equal(look.topColor, '#f2c521');
    assert.equal(look.hair, 'curly');
  }
  assert.ok(new Set(visits.map((look) => JSON.stringify(look))).size > 1);
});

test('every bot wears only gear that exists', () => {
  for (const name of BOT_NAMES) {
    const look = dressBot(randomLook(name));
    assert.deepEqual(sanitizeLook(look), look);
  }
});
