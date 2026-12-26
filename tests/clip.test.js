import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clipDuration,
  clipFromFile,
  clipToFile,
  FRAMES_PER_SECOND,
  Recorder,
  sampleClip,
} from '../src/replay/clip.js';
import { addCut, addSlowZone, cameraAt, rateAt } from '../src/replay/edit.js';
import { createFrame } from '../src/shared/frame.js';
import { DEFAULT_LOOK } from '../src/shared/gear.js';
import { popAt, skate } from './helpers.js';

function recordOllie(waitSeconds = 0) {
  const recorder = new Recorder();
  const skater = skate((s) => (s.time < waitSeconds ? {} : popAt(-1)(s)), {
    onStep: (s) => recorder.capture(s),
  });
  return { clip: recorder.finish(skater, DEFAULT_LOOK), skater };
}

test('a clip ends where the skater ended', () => {
  const { clip, skater } = recordOllie();
  const frame = sampleClip(clip, clipDuration(clip), createFrame());
  const oneFrameOfRolling = skater.speed / FRAMES_PER_SECOND + 0.01;
  assert.ok(Math.abs(frame.boardPosition[0] - skater.pose.boardPosition.x) < oneFrameOfRolling);
});

test('standing around before the first push is left out and events stay in place', () => {
  const { clip } = recordOllie(5);
  const { clip: withoutWait } = recordOllie(0);
  assert.ok(clipDuration(clip) < clipDuration(withoutWait) + 0.6);
  const land = clip.events.find((event) => event.type === 'land').time;
  assert.equal(sampleClip(clip, land + 0.05, createFrame()).surface, 'ground');
  assert.equal(sampleClip(clip, land - 0.05, createFrame()).surface, 'air');
});

test('sampling between frames gives a point between them', () => {
  const { clip } = recordOllie();
  const x = (time) => sampleClip(clip, time, createFrame()).boardPosition[0];
  const middle = 1.5 / FRAMES_PER_SECOND + 2;
  assert.ok(x(middle - 0.02) < x(middle) && x(middle) < x(middle + 0.02));
});

test('the default edit slows the trick down and cuts between cameras', () => {
  const { clip } = recordOllie();
  const pop = clip.events.find((event) => event.type === 'pop').time;
  assert.equal(rateAt(clip.edit, 0), 1);
  assert.ok(rateAt(clip.edit, pop + 0.3) < 1);
  assert.equal(cameraAt(clip.edit, 0), 'follow');
  assert.notEqual(cameraAt(clip.edit, pop), 'follow');
});

test('the extra trick after the landing gets its own slow motion', () => {
  const recorder = new Recorder();
  const skater = skate(
    (s) => (s.result ? { crouch: s.timeLeft > 2 && !s.isBonusUsed } : popAt(-1)(s)),
    { onStep: (s) => recorder.capture(s) },
  );
  const { edit, title } = recorder.finish(skater, DEFAULT_LOOK);
  assert.equal(title, 'Ollie + Ollie');
  assert.equal(edit.slowZones.length, 2);
  assert.ok(edit.slowZones[0].end <= edit.slowZones[1].start);
});

test('the default edit shows the stairs from below and from the rail', () => {
  const camerasOf = (script) => {
    const recorder = new Recorder();
    const skater = skate(script, { onStep: (s) => recorder.capture(s) });
    return recorder.finish(skater, DEFAULT_LOOK).edit.cuts.map(({ camera }) => camera);
  };
  const shots = ['follow', 'stairs', 'rail', 'stairs'];
  assert.deepEqual(camerasOf(popAt(-1)), shots);
  assert.deepEqual(
    camerasOf((s) => {
      if (s.mode === 'ride' && !s.result) s.position.z = 0;
      return popAt(-3)(s);
    }),
    shots,
  );
  // An ollie far up the runway is out of sight from below, so the camera stays behind.
  const flatOllie = (s) => ({ push: true, crouch: s.time > 0.6 && s.time < 1 });
  assert.equal(camerasOf(flatOllie)[0], 'follow');
});

test('a new cut or slow zone replaces the one at the same moment', () => {
  const empty = { cuts: [{ time: 0, camera: 'follow' }], slowZones: [] };
  const cut = addCut(addCut(empty, 1, 'side'), 1.01, 'drone');
  assert.deepEqual(
    cut.cuts.map(({ camera }) => camera),
    ['follow', 'drone'],
  );
  const slow = addSlowZone(addSlowZone(empty, 1, 0.5, 10), 1.2, 0.1, 10);
  assert.equal(slow.slowZones.length, 1);
  assert.equal(slow.slowZones[0].rate, 0.1);
});

test('a clip survives being written to a file and read back', () => {
  const { clip } = recordOllie();
  const copy = clipFromFile(clipToFile(clip));
  assert.deepEqual(copy.data, clip.data);
  assert.deepEqual(copy.events, clip.events);
  assert.deepEqual(copy.edit, clip.edit);
  assert.equal(copy.title, clip.title);
  assert.notEqual(copy.id, clip.id);
});

test('broken replay files are refused', () => {
  const { clip } = recordOllie();
  const file = JSON.parse(clipToFile(clip));
  assert.throws(() => clipFromFile('not json'));
  assert.throws(() => clipFromFile('{}'));
  assert.throws(() => clipFromFile(JSON.stringify({ ...file, data: file.data.slice(0, 40) })));
  assert.throws(() => clipFromFile(JSON.stringify({ ...file, version: 99 })));
});

test('recording works without HTTPS, where the browser has no crypto.randomUUID', (t) => {
  const getRandomValues = (bytes) => crypto.getRandomValues(bytes);
  const { crypto } = globalThis;
  t.mock.getter(globalThis, 'crypto', () => ({ getRandomValues }));
  const [first, second] = [recordOllie().clip, recordOllie().clip];
  assert.match(first.id, /^[0-9a-f]{32}$/);
  assert.notEqual(first.id, second.id);
});
