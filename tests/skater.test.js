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

/** Taps a turn key long enough for the board to stay across the rail. */
const turnAcross =
  (key, keys = {}) =>
  (s) =>
    isOnTheWayIn(s) ? { [key]: s.mode === 'air' && s.airTime < 0.22, ...keys } : {};
const slideWith = (key, keys, x = -3) =>
  skate(linedUpWithRail(popAt(x, turnAcross(key, keys)))).result.tricks;

test('on top of the rail the turning direction chooses a boardslide or a lipslide', () => {
  assert.deepEqual(slideWith('left'), ['BS Boardslide']);
  assert.deepEqual(slideWith('right'), ['BS Lipslide']);
});

test('beside the rail the end of the board that lands on it chooses the slide', () => {
  const slideFrom = (z, key) => {
    const script = popAt(-3, turnAcross(key));
    const skater = skate((s) => {
      if (s.mode === 'ride' && !s.result) s.position.z = z;
      return script(s);
    });
    assert.ok(Math.abs(skater.position.z - z) < 0.35, 'stays on its own side of the rail');
    return skater.result.tricks;
  };
  for (const distance of [0.25, 0.4, 0.6]) {
    assert.deepEqual(slideFrom(distance, 'left'), ['BS Noseslide'], `${distance} m`);
    assert.deepEqual(slideFrom(distance, 'right'), ['BS Tailslide'], `${distance} m`);
    assert.deepEqual(slideFrom(-distance, 'right'), ['FS Noseslide'], `-${distance} m`);
    assert.deepEqual(slideFrom(-distance, 'left'), ['FS Tailslide'], `-${distance} m`);
  }
});

test('a slide forgives when the board was turned too little or too much', () => {
  for (const seconds of [0.18, 0.22, 0.26, 0.3]) {
    const turn = (s) => ({ left: isOnTheWayIn(s) && s.mode === 'air' && s.airTime < seconds });
    const { tricks } = skate(linedUpWithRail(popAt(-3, turn))).result;
    assert.deepEqual(tricks, ['BS Boardslide'], `held for ${seconds} s`);
  }
});

test('a kickflip into a boardslide is named as one trick', () => {
  const skater = skate(
    linedUpWithRail(
      popAt(-3, (s) => ({
        ...turnAcross('left')(s),
        flipLeft: isOnTheWayIn(s) && inFirstMoments(s),
      })),
    ),
  );
  assert.deepEqual(skater.result.tricks, ['Kickflip BS Boardslide']);
});

test('trucks on the rail sound different from the deck', () => {
  const surfacesOf = (script) => {
    const surfaces = new Set();
    const skater = skate(linedUpWithRail(script), { onStep: (s) => surfaces.add(s.surface) });
    return { surfaces, clanks: skater.events.filter(({ type }) => type === 'clank').length };
  };
  const grind = surfacesOf(popAt(-3));
  assert.ok(grind.surfaces.has('truck') && !grind.surfaces.has('rail'));
  assert.equal(grind.clanks, 1);
  const slide = surfacesOf(popAt(-3, turnAcross('left')));
  assert.ok(slide.surfaces.has('rail') && !slide.surfaces.has('truck'));
  assert.equal(slide.clanks, 0);
});

test('holding the board in the air is a grab, worth more the longer it lasts', () => {
  const grabFor = (seconds) =>
    skate(popAt(-1, (s) => ({ grab: s.airTime > 0.1 && s.airTime < 0.1 + seconds }))).result;
  assert.deepEqual(grabFor(0.05).tricks, ['Ollie']);
  assert.deepEqual(grabFor(0.4).tricks, ['Indy']);
  assert.ok(grabFor(0.7).score > grabFor(0.4).score);
  assert.equal(grabFor(9).quality, 'sketchy');
});

test('a grab goes together with a flip and a spin', () => {
  const skater = skate(
    popAt(-1, (s) => ({
      flipLeft: inFirstMoments(s),
      left: s.airTime < 0.45,
      grab: s.velocity.y > -5,
    })),
  );
  assert.deepEqual(skater.result.tricks, ['FS 180 Kickflip Indy']);
});

test('the grabbing hand reaches the board', () => {
  for (const [stance, hand] of [
    ['regular', JOINT.handR],
    ['goofy', JOINT.handL],
  ]) {
    // The toe side edge itself is 13 cm from the middle of the board.
    let closest = Infinity;
    skate(
      popAt(-1, () => ({ grab: true })),
      {
        stance,
        onStep: ({ pose, mode, airTime }) => {
          if (mode !== 'air' || airTime < 0.5) return;
          const offset = [0, 1, 2].map(
            (axis) => pose.joints[hand * 3 + axis] - pose.boardPosition.getComponent(axis),
          );
          closest = Math.min(closest, Math.hypot(...offset));
        },
      },
    );
    assert.ok(closest < 0.16, `${stance} hand stays ${closest} m away`);
  }
});

test('popping early without a slide key gives a 50-50 when lined up with the rail', () => {
  const skater = skate(linedUpWithRail(popAt(-3)));
  assert.match(skater.result.tricks[0] ?? '', /50-50/);
});

test('W and S tip a grind onto the nose or the tail', () => {
  const grindWith = (keys) =>
    skate(linedUpWithRail(popAt(-3, (s) => (isOnTheWayIn(s) ? keys : {})))).result.tricks;
  assert.deepEqual(grindWith({ push: true }), ['BS Nosegrind']);
  assert.deepEqual(grindWith({ brake: true }), ['BS 5-0']);
});

test('losing the balance on the rail is a bail', () => {
  const skater = skate(linedUpWithRail(popAt(-3, (s) => ({ right: s.mode === 'grind' }), 1)));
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

/** An ollie down the stairs, then `after(skater)` once it has been landed. */
const thenAfterLanding = (after) => (skater) => (skater.result ? after(skater) : popAt(-1)(skater));
const crouchBriefly = (skater) => ({
  crouch: skater.mode === 'ride' && skater.timeLeft > 2 && !skater.isBonusUsed,
});

test('one more trick fits in after the landing and adds to the line', () => {
  const skater = skate(
    thenAfterLanding((s) => ({
      ...crouchBriefly(s),
      flipLeft: s.isBonusUsed && inFirstMoments(s),
    })),
  );
  assert.deepEqual(skater.result.tricks, ['Ollie', 'Kickflip']);
  assert.ok(skater.result.score > skate(popAt(-1)).result.score);
  assert.ok(skater.isFinished);
});

test('there is only one extra trick', () => {
  let pops = 0;
  const skater = skate(
    thenAfterLanding((s) => ({ crouch: Math.floor(s.time * 5) % 2 === 0 })),
    { onStep: (s) => (pops = s.events.filter(({ type }) => type === 'pop').length) },
  );
  assert.equal(pops, 2);
  assert.ok(skater.isFinished);
  assert.notEqual(skater.mode, 'bail');
});

test('bailing the extra trick keeps what was already landed', () => {
  const skater = skate(thenAfterLanding((s) => ({ ...crouchBriefly(s), flipLeft: s.isBonusUsed })));
  assert.equal(skater.mode, 'bail');
  assert.equal(skater.result.landed, true);
  assert.deepEqual(skater.result.tricks, ['Ollie']);
  assert.equal(skater.result.bonusReason, 'flip');
});

test('even the fastest skater has room for the extra trick', () => {
  const stats = { pop: 1.05, flip: 1, steer: 1, speed: 1.12, balance: 1, landing: 1 };
  const popLate = (s) => ({ crouch: s.mode === 'ride' && s.timeLeft > 0.1 && !s.isBonusUsed });
  const skater = skate(thenAfterLanding(popLate), { stats });
  assert.deepEqual(skater.result.tricks, ['Ollie', 'Ollie']);
  assert.equal(skater.result.bonusReason, null);
});

test('the pushing foot is on the ground while it gives speed', () => {
  skate((s) => ({ push: s.position.x < -8 }), {
    onStep: ({ pose, pushPhase, position }) => {
      if (pushPhase === null || pushPhase < 0.32 || pushPhase > 0.54) return;
      const ankle = pose.joints[JOINT.footR * 3 + 1] - position.y;
      assert.ok(Math.abs(ankle - 0.09) < 0.04, `ankle at ${ankle} in phase ${pushPhase}`);
    },
  });
});

test('pushing after an ollie on the flat still gives enough speed to clear the stairs', () => {
  for (const popTime of [0.4, 0.6, 0.8, 1, 1.2, 1.5]) {
    const CROUCH_TIME = 0.4;
    const skater = skate((s) => ({
      push: true,
      crouch: s.time > popTime && s.time < popTime + CROUCH_TIME,
    }));
    assert.deepEqual(skater.result.tricks, ['Ollie', 'Drop'], `ollie at ${popTime} s`);
  }
});

test('A or D always spins in the air, also when it was held before leaving the ground', () => {
  for (const [key, direction] of [
    ['left', 1],
    ['right', -1],
  ]) {
    const popWithKeyHeld = (s) => ({
      ...popAt(-1)(s),
      [key]: s.position.x > -1.3 && s.airTime < 0.45,
    });
    let spinAfterPop = 0;
    const skater = skate(popWithKeyHeld, {
      onStep: (s) => {
        if (s.mode === 'air' && s.airTime < 0.3) spinAfterPop = s.spin;
      },
    });
    assert.ok(spinAfterPop * direction > 1, `${key} turned ${spinAfterPop}`);
    assert.deepEqual(skater.result.tricks, [direction > 0 ? 'FS 180' : 'BS 180']);
  }
});

test('A or D held on the rail spins when leaving it', () => {
  let spinAfterRail = 0;
  skate(
    linedUpWithRail(
      popAt(-2.5, (s) => ({ left: !isOnTheWayIn(s) && s.position.x > RAIL.end.x - 0.3 })),
    ),
    {
      onStep: (s) => {
        if (s.mode === 'air' && s.trick.exit) spinAfterRail = s.spin;
      },
    },
  );
  assert.ok(spinAfterRail > 0.5, `turned ${spinAfterRail}`);
});

/** Rolls at speed on the runway with S held between two moments; tells what was seen. */
function powerslide(keys = {}, options = {}) {
  const seen = { slideTurn: 0, surfaces: new Set() };
  const isSliding = (s) => s.time > 1.2 && s.time < 1.7;
  skate((s) => (s.time < 1.2 ? { push: true } : isSliding(s) ? { brake: true, ...keys } : {}), {
    ...options,
    onStep: (s) => {
      if (s.time < 1.2) seen.speedBefore = s.speed;
      if (isSliding(s)) {
        seen.speedAfter = s.speed;
        seen.surfaces.add(s.surface);
        if (Math.abs(s.slideTurn) > Math.abs(seen.slideTurn)) seen.slideTurn = s.slideTurn;
      }
      if (s.time > 2 && s.time < 2.1) seen.turnLeftOver = s.slideTurn;
    },
  });
  return seen;
}

test('S on the ground powerslides: the board turns across, skids and brakes', () => {
  const seen = powerslide();
  assert.ok(seen.surfaces.has('powerslide'));
  assert.ok(seen.speedAfter < seen.speedBefore - 1);
  assert.equal(seen.turnLeftOver, 0);
});

test('a powerslide turns the chest forward, or the way A or D says', () => {
  assert.ok(powerslide().slideTurn > 1);
  assert.ok(powerslide({}, { stance: 'goofy' }).slideTurn < -1);
  assert.ok(powerslide({ right: true }).slideTurn < -1);
});

test('a powerslide after the landing keeps the trick', () => {
  let hasSkidded = false;
  const skater = skate((s) => (s.result ? { brake: true } : popAt(-1)(s)), {
    onStep: (s) => (hasSkidded ||= s.surface === 'powerslide'),
  });
  assert.ok(hasSkidded);
  assert.equal(skater.result.landed, true);
  assert.equal(skater.speed, 0);
});

test('an ollie straight out of a powerslide can be landed', () => {
  const skater = skate((s) => {
    if (s.mode !== 'ride' || s.result) return {};
    if (s.position.x < -1.6) return { push: true };
    if (s.position.x < -1.2) return { brake: true };
    return { crouch: s.position.x < -0.5 };
  });
  assert.equal(skater.result.landed, true);
  assert.deepEqual(skater.result.tricks, ['Ollie']);
});
