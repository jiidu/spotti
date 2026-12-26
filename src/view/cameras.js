// Camera angles. Each is a pure function of where the skater is, so a replay can jump to any
// moment and always shows the same picture.

import { Euler, Quaternion, Vector3 } from 'three';
import { clamp } from '../sim/math.js';
import { RAIL, SPOT } from '../sim/spot.js';

const view = (position, target, fov) => ({
  position: new Vector3(...position),
  target: new Vector3(...target),
  fov,
});

/** A long lens far away and a wide one up close: the skater keeps a steady size. */
function zoomFor(position, subject) {
  const SUBJECT_HEIGHT = 4.2;
  const distance = new Vector3(...position).distanceTo(subject);
  const fov = (2 * Math.atan(SUBJECT_HEIGHT / 2 / distance) * 180) / Math.PI;
  return clamp(fov, 14, 75);
}

function fixedCamera(position) {
  return (subject) => view(position, subject.toArray(), zoomFor(position, subject));
}

export const CAMERAS = {
  follow: ({ x, y, z }) => view([x - 3.6, y + 0.9, z + 1.7], [x + 1, y - 0.1, z], 55),
  side: ({ x, y }) => view([x + 0.5, y + 0.1, 6.6], [x + 0.2, y - 0.1, 0], 36),
  fisheye: ({ x, y, z }) => view([x + 1.15, y - 0.55, z + 1.25], [x, y - 0.1, z], 96),
  stairs: fixedCamera([SPOT.stairsEnd + 6.5, 0.5, 2.9]),
  rail: fixedCamera([RAIL.end.x + 0.9, 0.75, -1.5]),
  drone: ({ x, y, z }) => view([x - 1.8, y + 6, z + 0.4], [x + 0.4, y - 0.6, z], 42),
};

/** The camera while skating: low enough to feel fast, high enough to see the stairs coming. */
export function playView({ x, y, z }) {
  return view([x - 4, y + 1.15, z + 1.5], [x + 2.4, y - 0.35, z * 0.6], 58);
}

/** The menu shows the skater from the front, slowly from side to side. `chestSide` is 1 or -1. */
export function menuView({ x, y, z }, time, chestSide) {
  const angle = 0.35 + Math.sin(time * 0.35) * 0.5;
  const distance = 3.5;
  const position = [
    x + Math.sin(angle) * distance,
    y + 0.35,
    z + Math.cos(angle) * distance * chestSide,
  ];
  return view(position, [x, y - 0.1, z], 42);
}

const SHOWCASE_DISTANCE = 0.9;

/** Lifts the board in front of the skater and turns it, so both sides can be seen. */
export function showcaseBoard(frame, { x, y, z }, time) {
  const turning = new Quaternion().setFromEuler(new Euler(time * 0.7, 0, 0.3));
  return {
    ...frame,
    boardPosition: [x, y + 0.1, z + SHOWCASE_DISTANCE],
    boardQuaternion: turning.toArray(),
  };
}

export function showcaseView({ x, y, z }) {
  return view([x + 0.2, y + 0.25, z + SHOWCASE_DISTANCE + 1.35], [x, y + 0.08, z], 42);
}

export function applyView(camera, { position, target, fov }) {
  camera.position.copy(position);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
}

/** Moves a camera view smoothly after another one. */
export class SmoothView {
  constructor() {
    this.current = null;
  }

  cut() {
    this.current = null;
  }

  follow(target, dt) {
    if (!this.current) {
      this.current = target;
      return this.current;
    }
    const FOLLOW_RATE = 9;
    const amount = 1 - Math.exp(-FOLLOW_RATE * dt);
    this.current.position.lerp(target.position, amount);
    this.current.target.lerp(target.target, amount);
    this.current.fov += (target.fov - this.current.fov) * amount;
    return this.current;
  }
}
