// The one spot of the game: a raised runway, a set of stairs, a handrail down the middle and a
// landing. x runs in the skating direction, y is up and z is sideways. Units are metres.

const STEP_COUNT = 10;
const STEP_RISE = 0.16;
const STEP_TREAD = 0.4;

export const SPOT = {
  stepCount: STEP_COUNT,
  stepRise: STEP_RISE,
  stepTread: STEP_TREAD,
  topHeight: STEP_COUNT * STEP_RISE,
  // The first riser is at x = 0, so ten risers have nine treads between them.
  stairsEnd: (STEP_COUNT - 1) * STEP_TREAD,
  runwayStart: -16,
  // Long enough for rolling out, one more trick and rolling out again.
  landingEnd: 34,
  halfWidth: 4,
};

export const RAIL = {
  z: 0,
  radius: 0.03,
  start: { x: -0.4, y: SPOT.topHeight + 0.5 },
  end: { x: SPOT.stairsEnd + 0.5, y: 0.55 },
};

export const RAIL_SLOPE = (RAIL.end.y - RAIL.start.y) / (RAIL.end.x - RAIL.start.x);

export const START_POSITION = { x: -14, z: 0.9 };

/** Height of the ground at a point, or null where there is only the void. */
export function groundHeight(x, z) {
  const isOverVoid = Math.abs(z) > SPOT.halfWidth || x < SPOT.runwayStart || x > SPOT.landingEnd;
  if (isOverVoid) return null;
  if (x <= 0) return SPOT.topHeight;
  if (x >= SPOT.stairsEnd) return 0;
  const risersPassed = Math.floor(x / STEP_TREAD) + 1;
  return SPOT.topHeight - risersPassed * STEP_RISE;
}

export function isOnStairs(x) {
  return x > 0 && x < SPOT.stairsEnd;
}

export function isAlongRail(x) {
  return x >= RAIL.start.x && x <= RAIL.end.x;
}

export function railHeight(x) {
  return RAIL.start.y + (x - RAIL.start.x) * RAIL_SLOPE;
}
