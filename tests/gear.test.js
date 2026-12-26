import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_LOOK,
  MAX_NAME_LENGTH,
  randomLook,
  sanitizeLook,
  statsFor,
} from '../src/shared/gear.js';

test('a valid look passes through unchanged', () => {
  assert.deepEqual(sanitizeLook(DEFAULT_LOOK), DEFAULT_LOOK);
  const random = randomLook('Testi');
  assert.deepEqual(sanitizeLook(random), random);
});

test('anything invalid falls back to the default', () => {
  assert.deepEqual(sanitizeLook(null), DEFAULT_LOOK);
  const look = sanitizeLook({ name: 'a\u0000b'.repeat(40), deck: 'hoverboard', skin: 'red' });
  assert.equal(look.deck, DEFAULT_LOOK.deck);
  assert.equal(look.skin, DEFAULT_LOOK.skin);
  assert.equal(look.name.length, MAX_NAME_LENGTH);
  assert.ok(!look.name.includes('\u0000'));
});

test('parts change the stats together', () => {
  assert.equal(statsFor(DEFAULT_LOOK).flip, 1);
  const tuned = statsFor({ ...DEFAULT_LOOK, deck: 'slim', wheels: '50' });
  assert.ok(Math.abs(tuned.flip - 1.12 * 1.05) < 1e-9);
});
