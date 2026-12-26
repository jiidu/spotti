import { NO_INPUT, Skater } from '../src/sim/skater.js';

export const STEP = 1 / 120;

/**
 * Skates one attempt. `script(skater)` returns the keys held at that moment. The random source is
 * steady (no balance noise) unless given, so a script always gives the same attempt.
 */
export function skate(script, options = {}) {
  const skater = new Skater({ random: () => 0.5, ...options });
  const MAX_SECONDS = 20;
  while (!skater.isFinished && skater.time < MAX_SECONDS) {
    skater.step(STEP, { ...NO_INPUT, ...script(skater) });
    options.onStep?.(skater);
  }
  return skater;
}

/** Pushes, crouches at crouchAt and pops at popAt, then hands over to the air script. */
export function popAt(x, inAir = () => ({}), crouchDistance = 3.5) {
  return (skater) => {
    if (skater.mode !== 'ride' || skater.result) return inAir(skater);
    if (skater.position.x < x - crouchDistance) return { push: true };
    return { crouch: skater.position.x < x };
  };
}
