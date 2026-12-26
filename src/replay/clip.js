// A clip is one recorded attempt: packed frames, what happened when, and how it is edited.

import { sanitizeLook, cleanText } from '../shared/gear.js';
import { FRAME_LENGTH, packFrame, unpackBetween } from '../shared/frame.js';
import { createDefaultEdit, sanitizeEdit } from './edit.js';

export const FRAMES_PER_SECOND = 60;
const MAX_CLIP_SECONDS = 30;
const MAX_FRAMES = MAX_CLIP_SECONDS * FRAMES_PER_SECOND;
// How much standing around is kept before the first push.
const LEAD_IN_FRAMES = 30;
const FILE_VERSION = 1;
const EVENT_TYPES = ['pop', 'catch', 'grind', 'clank', 'land', 'bail'];
const MAX_TITLE_LENGTH = 120;
const MAX_EVENTS = 200;
const ID_BYTES = 16;

/** crypto.randomUUID is missing when the game is served over plain HTTP, as in a local network. */
function createId() {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export class Recorder {
  constructor() {
    this.start();
  }

  start() {
    this.frames = [];
    this.startTime = 0;
    this.nextFrameTime = 0;
    this.isMoving = false;
  }

  /** Call after every simulation step; it takes a frame when one is due. */
  capture(skater) {
    if (skater.time < this.nextFrameTime) return;
    this.nextFrameTime += 1 / FRAMES_PER_SECOND;
    const frame = new Int16Array(FRAME_LENGTH);
    packFrame(skater, frame);
    this.frames.push(frame);

    this.isMoving ||= skater.speed > 0 || skater.mode !== 'ride' || skater.pushPhase !== null;
    const limit = this.isMoving ? MAX_FRAMES : LEAD_IN_FRAMES;
    if (this.frames.length > limit) {
      this.frames.shift();
      this.startTime += 1 / FRAMES_PER_SECOND;
    }
  }

  finish(skater, look) {
    const data = new Int16Array(this.frames.length * FRAME_LENGTH);
    this.frames.forEach((frame, i) => data.set(frame, i * FRAME_LENGTH));
    const events = skater.events
      .map(({ time, type }) => ({ time: time - this.startTime, type }))
      .filter((event) => event.time >= 0);
    const { landed, reason, tricks, score } = skater.result;
    const clip = {
      id: createId(),
      createdAt: Date.now(),
      look: { ...look },
      title: landed ? tricks.join(' + ') : '',
      landed,
      reason,
      score,
      events,
      data,
    };
    clip.edit = createDefaultEdit(clip);
    return clip;
  }
}

export const frameCount = (clip) => clip.data.length / FRAME_LENGTH;

export const clipDuration = (clip) => (frameCount(clip) - 1) / FRAMES_PER_SECOND;

/** Unpacks the clip at a moment given in seconds. */
export function sampleClip(clip, time, frame) {
  const last = frameCount(clip) - 1;
  const position = Math.max(0, Math.min(last, time * FRAMES_PER_SECOND));
  const index = Math.floor(position);
  const next = Math.min(last, index + 1);
  const amount = position - index;
  return unpackBetween(clip.data, index * FRAME_LENGTH, next * FRAME_LENGTH, amount, frame);
}

// --- Files --------------------------------------------------------------------------------------

export function clipToFile(clip) {
  const bytes = new Uint8Array(clip.data.buffer, clip.data.byteOffset, clip.data.byteLength);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return JSON.stringify({
    format: 'spotti-replay',
    version: FILE_VERSION,
    ...clip,
    data: btoa(binary),
  });
}

/** Reads a replay file; throws an Error when the file is not a valid replay. */
export function clipFromFile(text) {
  const file = JSON.parse(text);
  if (file?.format !== 'spotti-replay' || file.version !== FILE_VERSION) {
    throw new Error('Not a replay file of this version');
  }
  const bytes = Uint8Array.from(atob(file.data), (character) => character.charCodeAt(0));
  const frameBytes = FRAME_LENGTH * Int16Array.BYTES_PER_ELEMENT;
  const frames = bytes.length / frameBytes;
  if (!Number.isInteger(frames) || frames < 2 || frames > MAX_FRAMES) {
    throw new Error('The replay has a wrong amount of data');
  }
  const clip = {
    // A new id, so an imported clip never replaces a saved one.
    id: createId(),
    createdAt: Number.isFinite(file.createdAt) ? file.createdAt : Date.now(),
    look: sanitizeLook(file.look),
    title: cleanText(file.title, MAX_TITLE_LENGTH),
    landed: file.landed === true,
    reason: cleanText(file.reason, MAX_TITLE_LENGTH) || null,
    score: Number.isFinite(file.score) ? Math.max(0, Math.round(file.score)) : 0,
    data: new Int16Array(bytes.buffer),
  };
  clip.events = sanitizeEvents(file.events, clipDuration(clip));
  clip.edit = sanitizeEdit(file.edit, clip);
  return clip;
}

function sanitizeEvents(events, duration) {
  if (!Array.isArray(events)) return [];
  return events
    .slice(0, MAX_EVENTS)
    .filter((event) => EVENT_TYPES.includes(event?.type))
    .filter((event) => event.time >= 0 && event.time <= duration)
    .map(({ time, type }) => ({ time, type }));
}
