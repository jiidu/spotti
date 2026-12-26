import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SkateInput } from '../src/input.js';

function createInput() {
  globalThis.HTMLInputElement ??= class {};
  const target = new EventTarget();
  globalThis.window = target;
  const input = new SkateInput();
  const send = (type, code) => target.dispatchEvent(Object.assign(new Event(type), { code }));
  return { input, send };
}

test('a key is held until it is released', () => {
  const { input, send } = createInput();
  send('keydown', 'KeyW');
  assert.equal(input.read().push, true);
  assert.equal(input.read().push, true);
  send('keyup', 'KeyW');
  assert.equal(input.read().push, false);
});

test('a tap between two frames is seen once', () => {
  const { input, send } = createInput();
  send('keydown', 'Space');
  send('keyup', 'Space');
  assert.equal(input.read().crouch, true);
  assert.equal(input.read().crouch, false);
});

test('leaving the window lets go of every key', () => {
  const { input, send } = createInput();
  send('keydown', 'KeyA');
  send('blur');
  assert.equal(input.read().left, false);
});

test('either Shift grabs', () => {
  for (const code of ['ShiftLeft', 'ShiftRight']) {
    const { input, send } = createInput();
    send('keydown', code);
    assert.equal(input.read().grab, true);
  }
});
