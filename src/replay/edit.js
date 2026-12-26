// The edit of a clip: which camera is on when, and where time slows down. It is plain data, so it
// is saved and shared together with the clip.
//   { cuts: [{ time, camera }], slowZones: [{ start, end, rate }] }

import { createFrame } from '../shared/frame.js';
import { SPOT } from '../sim/spot.js';
import { clipDuration, sampleClip } from './clip.js';

export const CAMERA_IDS = ['follow', 'side', 'fisheye', 'stairs', 'rail', 'drone'];
export const PLAYBACK_RATES = [0.1, 0.25, 0.5, 1];
const DEFAULT_SLOW_RATE = 0.25;
const MANUAL_ZONE_SECONDS = 0.8;
// How long before the landing a trick starts when it was only rolled off the edge.
const UNPOPPED_LEAD = 0.6;
const SIGHT_START = -5;
const SHORTEST_SHOT = 0.2;
const SAME_MOMENT = 0.05;
const MAX_ENTRIES = 50;

/** Splits a clip's events into tricks: { takeoff, grind, ending } with times in seconds. */
function findTricks(events) {
  const tricks = [];
  let pop;
  let grind;
  for (const { type, time } of events) {
    // Popping off the rail belongs to the trick that is already going on.
    if (type === 'pop') pop ??= time;
    else if (type === 'grind') grind ??= time;
    else if (type === 'land' || type === 'bail') {
      tricks.push({ takeoff: pop ?? Math.max(0, time - UNPOPPED_LEAD), grind, ending: time });
      pop = grind = undefined;
    }
  }
  return tricks;
}

const skaterX = (clip, time) => sampleClip(clip, time, createFrame()).boardPosition[0];

/**
 * Cuts and slow motion made from what happened. The cameras below the stairs and at the rail show
 * the tricks, as they look the best, and every trick is slowed down.
 */
export function createDefaultEdit(clip) {
  const duration = clipDuration(clip);
  const cuts = [{ time: 0, camera: 'follow' }];
  const slowZones = [];
  const addDefaultCut = (time, camera) => {
    const last = cuts.at(-1);
    const isInOrder = time > last.time + SHORTEST_SHOT && time < duration;
    if (isInOrder && camera !== last.camera) cuts.push({ time, camera });
  };
  for (const { takeoff, grind, ending } of findTricks(clip.events)) {
    const takeoffX = skaterX(clip, takeoff);
    // Further up the runway the edge of the platform hides the skater from both cameras.
    const isInSight = takeoffX > SIGHT_START;
    const isAtStairs = isInSight && takeoffX < SPOT.stairsEnd;
    if (isInSight) addDefaultCut(takeoff - 0.5, 'stairs');
    if (isAtStairs) addDefaultCut(grind === undefined ? takeoff + 0.2 : grind - 0.1, 'rail');
    if (isInSight) addDefaultCut(ending - 0.05, 'stairs');

    const start = Math.max(slowZones.at(-1)?.end ?? 0, takeoff - 0.1);
    const end = Math.min(duration, ending + 0.2);
    if (start < end) slowZones.push({ start, end, rate: DEFAULT_SLOW_RATE });
  }
  return { cuts, slowZones };
}

export function cameraAt(edit, time) {
  return edit.cuts.findLast((cut) => cut.time <= time)?.camera ?? 'follow';
}

export function rateAt(edit, time) {
  return edit.slowZones.find((zone) => time >= zone.start && time < zone.end)?.rate ?? 1;
}

/** Adds a camera change at a moment, or changes the one that is already there. */
export function addCut(edit, time, camera) {
  const others = edit.cuts.filter((cut) => Math.abs(cut.time - time) > SAME_MOMENT);
  const cuts = [...others, { time, camera }].sort((a, b) => a.time - b.time);
  return { ...edit, cuts };
}

/** Adds slow motion from a moment on. A new zone replaces the ones it overlaps. */
export function addSlowZone(edit, time, rate, duration) {
  const zone = { start: time, end: Math.min(duration, time + MANUAL_ZONE_SECONDS), rate };
  const others = edit.slowZones.filter(
    (other) => other.end <= zone.start || other.start >= zone.end,
  );
  return { ...edit, slowZones: [...others, zone].sort((a, b) => a.start - b.start) };
}

export const clearEdit = () => ({ cuts: [{ time: 0, camera: 'follow' }], slowZones: [] });

export function sanitizeEdit(value, clip) {
  const duration = clipDuration(clip);
  if (!Array.isArray(value?.cuts) || !Array.isArray(value?.slowZones)) {
    return createDefaultEdit(clip);
  }
  const isMoment = (time) => Number.isFinite(time) && time >= 0 && time <= duration;
  const cuts = value.cuts
    .filter((cut) => isMoment(cut?.time) && CAMERA_IDS.includes(cut.camera))
    .slice(0, MAX_ENTRIES)
    .map(({ time, camera }) => ({ time, camera }));
  const slowZones = value.slowZones
    .filter((zone) => isMoment(zone?.start) && isMoment(zone.end) && zone.start < zone.end)
    .filter((zone) => PLAYBACK_RATES.includes(zone.rate))
    .slice(0, MAX_ENTRIES)
    .map(({ start, end, rate }) => ({ start, end, rate }));
  return { cuts, slowZones };
}
