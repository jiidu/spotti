// Names and points for tricks. A trick is what happens between leaving the ground and landing:
//   { entry, grind, exit, clearedStairs }
// where entry and exit are { popped, flips: [flip ids], spin, grabTime }, spin is in
// radians, grabTime is in seconds
// and grind is { type, side, metres } or null.

import { FLIPS } from './flips.js';

export const GRINDS = {
  fiftyFifty: { name: '50-50', points: 300 },
  fiveO: { name: '5-0', points: 380 },
  nosegrind: { name: 'Nosegrind', points: 420 },
  boardslide: { name: 'Boardslide', points: 350 },
  lipslide: { name: 'Lipslide', points: 450 },
  noseslide: { name: 'Noseslide', points: 400 },
  tailslide: { name: 'Tailslide', points: 430 },
};

// The back hand on the toe side, between the feet.
const GRAB_NAME = 'Indy';

const COUNT_PREFIXES = ['', '', 'Double ', 'Triple ', 'Quad '];
const POINTS = {
  ollie: 100,
  drop: 50,
  halfTurn: 150,
  clearedStairs: 300,
  grindMetre: 60,
  grab: 150,
  grabSecond: 300,
};
const QUALITY_MULTIPLIERS = { clean: 1.25, ok: 1, sketchy: 0.7 };

const countHalfTurns = (spin) => Math.round(Math.abs(spin) / Math.PI);

/** Joins repeated flips: two kickflips in a row are a double kickflip. */
function nameFlips(flips) {
  const groups = [];
  for (const id of flips) {
    const last = groups.at(-1);
    if (last?.id === id) last.count += 1;
    else groups.push({ id, count: 1 });
  }
  return groups
    .map(({ id, count }) => (COUNT_PREFIXES[count] ?? `${count}x `) + FLIPS[id].name)
    .join(' to ');
}

/** For a regular rider a turn to the left opens the chest forward, which is frontside. */
function nameSpin(spin, stanceSign) {
  const halfTurns = countHalfTurns(spin);
  if (halfTurns === 0) return '';
  const side = spin * stanceSign > 0 ? 'FS' : 'BS';
  return `${side} ${halfTurns * 180}`;
}

function nameAir(air, stanceSign) {
  const grab = air.grabTime > 0 ? GRAB_NAME : '';
  return [nameSpin(air.spin, stanceSign), nameFlips(air.flips), grab].filter(Boolean).join(' ');
}

export function nameTrick(trick, stanceSign) {
  const entry = nameAir(trick.entry, stanceSign);
  if (!trick.grind) return entry || (trick.entry.popped ? 'Ollie' : 'Drop');
  const grind = `${trick.grind.side} ${GRINDS[trick.grind.type].name}`;
  const exit = trick.exit ? nameAir(trick.exit, stanceSign) : '';
  return [entry, grind, exit && `${exit} Out`].filter(Boolean).join(' ');
}

function scoreAir(air) {
  const flips = air.flips.reduce((sum, id) => sum + FLIPS[id].points, 0);
  const spins = countHalfTurns(air.spin) * POINTS.halfTurn;
  const grab = air.grabTime > 0 ? POINTS.grab + air.grabTime * POINTS.grabSecond : 0;
  return flips + spins + grab + (air.popped ? POINTS.ollie : 0);
}

export function scoreTrick(trick, quality) {
  let points = Math.max(scoreAir(trick.entry), POINTS.drop);
  if (trick.exit) points += scoreAir(trick.exit);
  if (trick.grind) {
    points += GRINDS[trick.grind.type].points + trick.grind.metres * POINTS.grindMetre;
  }
  if (trick.clearedStairs) points += POINTS.clearedStairs;
  return Math.round(points * QUALITY_MULTIPLIERS[quality]);
}

/** Every trick in a line raises the value of the whole line. */
export function scoreLine(line) {
  const LINE_BONUS_PER_TRICK = 0.25;
  const total = line.reduce((sum, trick) => sum + trick.points, 0);
  return Math.round(total * (1 + LINE_BONUS_PER_TRICK * Math.max(0, line.length - 1)));
}
