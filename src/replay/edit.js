// The edit of a clip: which camera is on when, and where time slows down. It is plain data, so it
// is saved and shared together with the clip.
//   { cuts: [{ time, camera }], slowZones: [{ start, end, rate }] }

import { clipDuration } from './clip.js';

export const CAMERA_IDS = ['follow', 'side', 'fisheye', 'stairs', 'rail', 'drone'];
export const PLAYBACK_RATES = [0.1, 0.25, 0.5, 1];
const DEFAULT_SLOW_RATE = 0.25;
const MANUAL_ZONE_SECONDS = 0.8;
const SAME_MOMENT = 0.05;
const MAX_ENTRIES = 50;

/** Cuts and slow motion made from what happened: the trick itself is always slowed down. */
export function createDefaultEdit(clip) {
  const duration = clipDuration(clip);
  const find = (type) => clip.events.findLast((event) => event.type === type)?.time;
  const pop = find('pop');
  const grind = find('grind');
  const ending = find('land') ?? find('bail') ?? duration;
  const takeoff = pop !== undefined && pop < ending ? pop : Math.max(0, ending - 0.6);

  const cuts = [{ time: 0, camera: 'follow' }];
  const addCut = (time, camera) => {
    if (time > cuts.at(-1).time + 0.2 && time < duration) cuts.push({ time, camera });
  };
  addCut(takeoff - 0.7, 'side');
  if (grind !== undefined) addCut(grind - 0.1, 'rail');
  addCut(ending - 0.05, 'stairs');

  const slowStart = Math.max(0, takeoff - 0.1);
  const slowEnd = Math.min(duration, ending + 0.2);
  return { cuts, slowZones: [{ start: slowStart, end: slowEnd, rate: DEFAULT_SLOW_RATE }] };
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
