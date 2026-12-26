// Plays a clip: where in time we are, how fast it goes and which camera is on. "director" means
// that the clip's own edit decides.

import { Vector3 } from 'three';
import { createFrame } from '../shared/frame.js';
import { JOINT } from '../sim/joints.js';
import { clamp } from '../sim/math.js';
import { clipDuration, FRAMES_PER_SECOND, sampleClip } from './clip.js';
import { cameraAt, rateAt } from './edit.js';

export const DIRECTOR = 'director';
export const FREE_CAMERA = 'free';

// The camera follows an average over this many seconds, so it does not shake with the body.
const SUBJECT_SMOOTHING = 0.24;
const SUBJECT_SAMPLES = 5;

/** The middle of the body in a frame: what cameras look at. */
export function subjectOf(frame) {
  const left = new Vector3().fromArray(frame.joints, JOINT.hipL * 3);
  const right = new Vector3().fromArray(frame.joints, JOINT.hipR * 3);
  return left.add(right).multiplyScalar(0.5);
}

export class ReplayPlayer {
  constructor(clip) {
    this.clip = clip;
    this.duration = clipDuration(clip);
    this.time = 0;
    this.isPlaying = true;
    this.speed = DIRECTOR;
    this.camera = DIRECTOR;
    this.frame = createFrame();
    this.sampleFrame = createFrame();
    this.passedEvents = [];
  }

  get rate() {
    return this.speed === DIRECTOR ? rateAt(this.clip.edit, this.time) : this.speed;
  }

  get activeCamera() {
    return this.camera === DIRECTOR ? cameraAt(this.clip.edit, this.time) : this.camera;
  }

  get isAtEnd() {
    return this.time >= this.duration;
  }

  togglePlaying() {
    if (this.isAtEnd) this.time = 0;
    this.isPlaying = !this.isPlaying;
  }

  seek(time) {
    this.time = clamp(time, 0, this.duration);
  }

  stepFrames(count) {
    this.isPlaying = false;
    this.seek(this.time + count / FRAMES_PER_SECOND);
  }

  /** Moves time forward. Events that were passed are in `passedEvents` until the next call. */
  advance(dt) {
    this.passedEvents = [];
    if (!this.isPlaying) return;
    const start = this.time;
    this.seek(start + dt * this.rate);
    this.passedEvents = this.clip.events.filter(({ time }) => time > start && time <= this.time);
    if (this.isAtEnd) this.isPlaying = false;
  }

  currentFrame() {
    return sampleClip(this.clip, this.time, this.frame);
  }

  subject() {
    const sum = new Vector3();
    for (let i = 0; i < SUBJECT_SAMPLES; i++) {
      const offset = (i / (SUBJECT_SAMPLES - 1) - 0.5) * SUBJECT_SMOOTHING;
      sum.add(subjectOf(sampleClip(this.clip, this.time + offset, this.sampleFrame)));
    }
    return sum.divideScalar(SUBJECT_SAMPLES);
  }
}
