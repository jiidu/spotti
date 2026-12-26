import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINT, JOINT_COUNT } from '../src/sim/joints.js';
import { RAIL } from '../src/sim/spot.js';
import { popAt, skate } from './helpers.js';

const inFirstMoments = (skater) => skater.mode === 'air' && skater.airTime < 0.2;
const linedUpWithRail = (script) => (skater) => {
  if (skater.mode === 'ride' && !skater.result) skater.position.z = RAIL.z;
  return script(skater);
};
const isOnTheWayIn = (skater) => !skater.trick?.grind;

test('standing still never ends the attempt', () => {
  const skater = skate(() => ({}));
  assert.equal(skater.result, null);
});

test('an ollie clears the stairs and ends the attempt', () => {
  const skater = skate(popAt(-1));
  assert.equal(skater.result.landed, true);
  assert.deepEqual(skater.result.tricks, ['Ollie']);
  assert.ok(skater.isFinished);
});

test('a flip key tapped in the air makes a kickflip', () => {
  const skater = skate(popAt(-1, (s) => ({ flipLeft: inFirstMoments(s) })));
  assert.deepEqual(skater.result.tricks, ['Kickflip']);
});

test('holding the flip key makes a double kickflip', () => {
  const skater = skate(popAt(-1, (s) => ({ flipLeft: s.mode === 'air' && s.airTime < 0.5 })));
  assert.deepEqual(skater.result.tricks, ['Double Kickflip']);
});

test('a second flip key soon after the first makes a combined flip', () => {
  const skater = skate(
    popAt(-1, (s) => ({
      flipLeft: inFirstMoments(s),
      flipDown: s.airTime > 0.03 && s.airTime < 0.2,
    })),
  );
  assert.deepEqual(skater.result.tricks, ['Varial Kickflip']);
});

test('a flip started too late ends in a bail', () => {
  const skater = skate(popAt(-1, (s) => ({ flipLeft: s.mode === 'air' && s.velocity.y < -5.5 })));
  assert.equal(skater.result.landed, false);
  assert.equal(skater.result.reason, 'flip');
  assert.equal(skater.result.score, 0);
});

test('turning left is frontside for regular and backside for goofy', () => {
  const turnLeft = popAt(-1, (s) => ({
    left: s.mode === 'air' && s.airTime > 0.05 && s.airTime < 0.45,
  }));
  assert.deepEqual(skate(turnLeft).result.tricks, ['FS 180']);
  assert.deepEqual(skate(turnLeft, { stance: 'goofy' }).result.tricks, ['BS 180']);
});

test('rolling slowly down the stairs is a bail', () => {
  const skater = skate((s) => ({ push: s.speed < 1.5 && s.pushPhase === null }));
  assert.equal(skater.result.reason, 'stairs');
});

test('riding straight into the rail is a bail', () => {
  const skater = skate(linedUpWithRail(() => ({ push: true })));
  assert.equal(skater.result.reason, 'rail');
});

test('riding off the side falls into the void', () => {
  const skater = skate((s) => ({ push: true, right: true }));
  assert.equal(skater.result.reason, 'void');
});

test('slides are chosen by which end of the board goes over the rail', () => {
  const slide = (keys) => skate(popAt(-2.5, (s) => (isOnTheWayIn(s) ? keys : {}))).result.tricks;
  assert.deepEqual(slide({ boardslide: true }), ['BS Boardslide']);
  assert.deepEqual(slide({ lipslide: true }), ['BS Lipslide']);
  assert.deepEqual(slide({ boardslide: true, brake: true }), ['BS Tailslide']);
  assert.deepEqual(slide({ boardslide: true, push: true }), ['BS Noseslide']);
});

test('a kickflip into a boardslide is named as one trick', () => {
  const skater = skate(
    popAt(-2.5, (s) => (isOnTheWayIn(s) ? { flipLeft: inFirstMoments(s), boardslide: true } : {})),
  );
  assert.deepEqual(skater.result.tricks, ['Kickflip BS Boardslide']);
});

test('popping early without a slide key gives a 50-50 when lined up with the rail', () => {
  const skater = skate(linedUpWithRail(popAt(-3)));
  assert.match(skater.result.tricks[0] ?? '', /50-50/);
});

test('losing the balance on the rail is a bail', () => {
  const skater = skate(
    popAt(-3, (s) => (isOnTheWayIn(s) ? { boardslide: true } : { right: s.mode === 'grind' }), 1),
  );
  assert.equal(skater.result.reason, 'balance');
});

test('several tricks on the way make a line', () => {
  const skater = skate((s) => {
    const isFirstOllie = s.position.x < -7;
    if (s.mode === 'air') return { flipLeft: inFirstMoments(s) && isFirstOllie };
    if (s.result) return {};
    if (isFirstOllie)
      return { push: s.position.x < -10, crouch: s.position.x > -9.6 && s.position.x < -9 };
    return popAt(-0.6, undefined, 2)(s);
  });
  assert.deepEqual(skater.result.tricks, ['Kickflip', 'Ollie']);
});

test('the body stays in one piece through a fall', () => {
  let longestShin = 0;
  const skater = skate((s) => ({ push: s.speed < 2.5 }), {
    onStep: ({ pose }) => {
      const [knee, foot] = [JOINT.kneeL * 3, JOINT.footL * 3];
      const difference = [0, 1, 2].map(
        (axis) => pose.joints[knee + axis] - pose.joints[foot + axis],
      );
      longestShin = Math.max(longestShin, Math.hypot(...difference));
      assert.ok(pose.joints.every(Number.isFinite));
      assert.equal(pose.joints.length, JOINT_COUNT * 3);
    },
  });
  assert.equal(skater.result.landed, false);
  assert.ok(longestShin < 0.55, `shin stretched to ${longestShin}`);
});
