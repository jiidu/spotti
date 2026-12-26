export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const lerp = (from, to, amount) => from + (to - from) * amount;

/** Moves a value towards a target by at most maxStep. */
export function approach(value, target, maxStep) {
  return value + clamp(target - value, -maxStep, maxStep);
}

/** Frame rate independent easing towards a target; a higher rate gets there sooner. */
export function ease(value, target, rate, dt) {
  return lerp(target, value, Math.exp(-rate * dt));
}

export function smoothstep(value) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

export const QUARTER_TURN = Math.PI / 2;

export const nearestQuarterTurn = (angle) => Math.round(angle / QUARTER_TURN) * QUARTER_TURN;

export const nearestHalfTurn = (angle) => Math.round(angle / Math.PI) * Math.PI;
