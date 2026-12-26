// A falling body made of points held together by sticks (Verlet integration), and the loose board
// that tumbles beside it. Both write to the same pose the animation used.

import { Quaternion, Vector3 } from 'three';
import { BODY, JOINT, JOINT_COUNT } from './joints.js';
import { clamp } from './math.js';
import { groundHeight, isAlongRail, RAIL, railHeight } from './spot.js';

const GRAVITY = 9.81;
const SOLVER_ITERATIONS = 6;
const AIR_DAMPING = 0.15;
const GROUND_FRICTION = 6;
// Points deeper than this are beside the platform, not inside it.
const MAX_PENETRATION = 0.4;
const TUMBLE_SPEED = 2.2;

const JOINT_RADIUS = {
  head: 0.13,
  neck: 0.1,
  hipL: 0.1,
  hipR: 0.1,
  shoulderL: 0.08,
  shoulderR: 0.08,
};
const DEFAULT_JOINT_RADIUS = 0.06;

const across = (halfWidth) => halfWidth * 2;

// Lengths come from BODY and not from the pose, so the body cannot shrink over many falls.
const STICKS = [
  ['shoulderL', 'shoulderR', across(BODY.shoulderHalfWidth)],
  ['hipL', 'hipR', across(BODY.hipHalfWidth)],
  ['neck', 'head', BODY.neckToHead],
  ['head', 'face', BODY.headToFace],
];
for (const side of ['L', 'R']) {
  STICKS.push(
    [`shoulder${side}`, `elbow${side}`, BODY.upperArm],
    [`elbow${side}`, `hand${side}`, BODY.foreArm],
    [`hip${side}`, `knee${side}`, BODY.thigh],
    [`knee${side}`, `foot${side}`, BODY.shin],
  );
}
// Braces that keep the torso and neck in shape; their length is taken from the pose at the start.
const BRACES = [
  ['neck', 'shoulderL'],
  ['neck', 'shoulderR'],
  ['neck', 'hipL'],
  ['neck', 'hipR'],
  ['shoulderL', 'hipL'],
  ['shoulderR', 'hipR'],
  ['shoulderL', 'hipR'],
  ['shoulderR', 'hipL'],
  ['face', 'neck'],
];
// Joints that must not come closer than this, so that limbs and the neck do not fold flat.
const SPREADERS = [
  ['head', 'shoulderL', 0.2],
  ['head', 'shoulderR', 0.2],
  ['handL', 'shoulderL', 0.25],
  ['handR', 'shoulderR', 0.25],
  ['footL', 'hipL', 0.4],
  ['footR', 'hipR', 0.4],
  ['kneeL', 'kneeR', 0.14],
  ['footL', 'footR', 0.14],
  ['kneeL', 'neck', 0.35],
  ['kneeR', 'neck', 0.35],
];

export class Ragdoll {
  constructor(pose, velocity, random) {
    this.pose = pose;
    this.points = [];
    this.previous = [];
    this.lastDt = 1 / 120;
    this.throwBody(velocity, random);
    this.sticks = STICKS.map(([a, b, length]) => ({ a: JOINT[a], b: JOINT[b], length }));
    for (const [a, b] of BRACES) {
      const length = this.points[JOINT[a]].distanceTo(this.points[JOINT[b]]);
      this.sticks.push({ a: JOINT[a], b: JOINT[b], length });
    }
    this.spreaders = SPREADERS.map(([a, b, length]) => ({ a: JOINT[a], b: JOINT[b], length }));
    this.radii = Object.keys(JOINT).map((name) => JOINT_RADIUS[name] ?? DEFAULT_JOINT_RADIUS);
    this.board = new LooseBoard(pose, velocity, random);
  }

  /** The feet stop at the obstacle while the upper body keeps going, which starts the tumble. */
  throwBody(velocity, random) {
    const feetY = this.pose.boardPosition.y;
    const sideKick = (random() - 0.5) * 1.6;
    for (let i = 0; i < JOINT_COUNT; i++) {
      const point = new Vector3().fromArray(this.pose.joints, i * 3);
      const height = clamp((point.y - feetY) / 1.6, 0, 1);
      const pointVelocity = velocity.clone();
      pointVelocity.x += (height - 0.4) * TUMBLE_SPEED;
      pointVelocity.z += sideKick * height;
      this.points.push(point);
      this.previous.push(point.clone().addScaledVector(pointVelocity, -this.lastDt));
    }
  }

  get speed() {
    const hip = JOINT.hipL;
    return this.points[hip].distanceTo(this.previous[hip]) / this.lastDt;
  }

  step(dt) {
    this.integrate(dt);
    for (let i = 0; i < SOLVER_ITERATIONS; i++) {
      for (const stick of this.sticks) this.solveStick(stick, false);
      for (const spreader of this.spreaders) this.solveStick(spreader, true);
    }
    for (let i = 0; i < JOINT_COUNT; i++) this.collide(i, dt);
    this.points.forEach((point, i) => point.toArray(this.pose.joints, i * 3));
    this.board.step(dt);
    this.lastDt = dt;
  }

  integrate(dt) {
    const keep = Math.exp(-AIR_DAMPING * dt);
    this.points.forEach((point, i) => {
      const moved = point.clone().sub(this.previous[i]).multiplyScalar(keep);
      this.previous[i].copy(point);
      point.add(moved);
      point.y -= GRAVITY * dt * dt;
    });
  }

  solveStick({ a, b, length }, isMinimumOnly) {
    const delta = this.points[b].clone().sub(this.points[a]);
    const distance = delta.length() || 1e-6;
    if (isMinimumOnly && distance >= length) return;
    delta.multiplyScalar((distance - length) / distance / 2);
    this.points[a].add(delta);
    this.points[b].sub(delta);
  }

  collide(index, dt) {
    const point = this.points[index];
    const previous = this.previous[index];
    const radius = this.radii[index];
    pushOutOfRail(point, radius);

    const ground = groundHeight(point.x, point.z);
    if (ground === null) return;
    const penetration = ground + radius - point.y;
    if (penetration <= 0 || penetration > MAX_PENETRATION) return;
    point.y += penetration;
    previous.y = point.y;
    const slip = Math.exp(-GROUND_FRICTION * dt);
    previous.x = point.x - (point.x - previous.x) * slip;
    previous.z = point.z - (point.z - previous.z) * slip;
  }
}

function pushOutOfRail(point, radius) {
  if (!isAlongRail(point.x)) return;
  const dy = point.y - railHeight(point.x);
  const dz = point.z - RAIL.z;
  const distance = Math.hypot(dy, dz) || 1e-6;
  const overlap = radius + RAIL.radius - distance;
  if (overlap <= 0) return;
  point.y += (dy / distance) * overlap;
  point.z += (dz / distance) * overlap;
}

const BOARD_REST_HEIGHT = 0.1;
const BOARD_BOUNCE = 0.35;
const BOARD_FLATTEN_RATE = 9;

class LooseBoard {
  constructor(pose, velocity, random) {
    this.position = pose.boardPosition;
    this.quaternion = pose.boardQuaternion;
    const scatter = (size) => (random() - 0.5) * size;
    this.velocity = velocity.clone().multiplyScalar(0.75);
    this.velocity.add(new Vector3(0, 1.2 + random(), scatter(3)));
    this.angularVelocity = new Vector3(scatter(16), scatter(8), scatter(10));
  }

  step(dt) {
    this.velocity.y -= GRAVITY * dt;
    this.position.addScaledVector(this.velocity, dt);
    this.rotate(dt);

    const ground = groundHeight(this.position.x, this.position.z);
    if (ground === null) return;
    const penetration = ground + BOARD_REST_HEIGHT - this.position.y;
    if (penetration <= 0 || penetration > MAX_PENETRATION) return;
    this.position.y += penetration;
    this.velocity.y = Math.abs(this.velocity.y) * BOARD_BOUNCE;
    this.velocity.x *= Math.exp(-dt * 2);
    this.velocity.z *= Math.exp(-dt * 2);
    this.angularVelocity.multiplyScalar(Math.exp(-dt * 20));
    this.flatten(dt);
  }

  rotate(dt) {
    const angle = this.angularVelocity.length() * dt;
    if (angle < 1e-6) return;
    const axis = this.angularVelocity.clone().normalize();
    this.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, angle)).normalize();
  }

  /** On the ground the board settles on its wheels or upside down, whichever is closer. */
  flatten(dt) {
    const boardUp = new Vector3(0, 1, 0).applyQuaternion(this.quaternion);
    const restingUp = new Vector3(0, boardUp.y >= 0 ? 1 : -1, 0);
    const correction = new Quaternion().setFromUnitVectors(boardUp, restingUp);
    const partial = new Quaternion().slerp(correction, 1 - Math.exp(-BOARD_FLATTEN_RATE * dt));
    this.quaternion.premultiply(partial).normalize();
  }
}
