// Turns the skater's state into joint positions and a board transform.

import { Quaternion, Vector3 } from 'three';
import { FLIPS } from './flips.js';
import { BODY, JOINT, JOINT_COUNT } from './joints.js';
import { clamp, lerp, smoothstep } from './math.js';

const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);

const HIP_HEIGHT = { standing: 0.94, crouched: 0.5 };
const FOOT_SPACING = 0.23;
const DECK_THICKNESS = 0.015;

// One push as paths over its phase, 0 to 1. Metres from the skater's place on the ground; the
// foot is on the ground from 0.3 to 0.58, which is when the simulation gives speed.
const PUSH_FOOT_PATH = {
  forward: [
    [0, -0.23],
    [0.3, 0.36],
    [0.58, -0.46],
    [0.72, -0.66],
    [1, -0.23],
  ],
  side: [
    [0, 0.06],
    [0.3, 0.19],
    [0.58, 0.19],
    [1, 0.04],
  ],
  height: [
    [0, 0.16],
    [0.14, 0.2],
    [0.3, 0],
    [0.56, 0],
    [0.74, 0.3],
    [1, 0.16],
  ],
};
// The front knee gives in as the foot reaches the ground and straightens in the glide.
const PUSH_HIP_PATH = [
  [0, -0.1],
  [0.28, -0.22],
  [0.56, -0.18],
  [0.76, -0.05],
  [1, -0.1],
];
const PUSH_ARM_SWING = [
  [0, 0],
  [0.3, -0.2],
  [0.68, 0.26],
  [1, 0],
];
// A grab folds the body: the board comes up and the hips come down.
const GRAB_BOARD_LIFT = 0.16;
const GRAB_HIP_DROP = 0.14;

const SKID_LEAN_BACK = 0.2;

// How far the chest turns towards the skating direction while pushing.
const PUSH_BODY_TURN = 1.05;

/** A point in a frame of three axes: along the board, up and towards the chest side. */
function offsetPoint(origin, along, up, chest, a, u, c) {
  return origin.clone().addScaledVector(along, a).addScaledVector(up, u).addScaledVector(chest, c);
}

/** Two-bone inverse kinematics: where the knee or elbow goes. Pulls `end` in if out of reach. */
export function solveLimb(root, end, upperLength, lowerLength, bendDirection) {
  const direction = end.clone().sub(root);
  const maxReach = (upperLength + lowerLength) * 0.999;
  const distance = clamp(direction.length(), Math.abs(upperLength - lowerLength) + 0.01, maxReach);
  direction.normalize();
  end.copy(root).addScaledVector(direction, distance);

  const alongBone = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
  const bendHeight = Math.sqrt(Math.max(0, upperLength ** 2 - alongBone ** 2));
  const bend = bendDirection.clone().addScaledVector(direction, -bendDirection.dot(direction));
  bend.normalize();
  return root.clone().addScaledVector(direction, alongBone).addScaledVector(bend, bendHeight);
}

export class Pose {
  constructor() {
    this.joints = new Float32Array(JOINT_COUNT * 3);
    this.boardPosition = new Vector3();
    this.boardQuaternion = new Quaternion();
  }

  setJoint(name, point) {
    point.toArray(this.joints, JOINT[name] * 3);
  }

  update(skater) {
    this.updateBoard(skater);
    this.updateBody(skater);
  }

  updateBoard(skater) {
    const { flip, stanceSign } = skater;
    const definition = flip && FLIPS[flip.id];
    const progress = flip ? smoothstep(flip.progress) : 0;
    const roll = definition ? -definition.roll * 2 * Math.PI * progress * stanceSign : 0;
    const shove = definition ? definition.shove * 2 * Math.PI * progress * stanceSign : 0;
    const yaw = skater.heading + skater.boardTurn + skater.spin + skater.slideTurn + shove;

    // The nose may point backwards after a half turn; pitch is about the skating direction.
    const noseDirection = Math.cos(skater.boardTurn + skater.spin + shove) >= 0 ? 1 : -1;
    const balanceRoll = skater.isSliding ? 0 : skater.lean * 0.35 * noseDirection;
    this.boardQuaternion
      .setFromAxisAngle(Y_AXIS, yaw)
      .multiply(new Quaternion().setFromAxisAngle(Z_AXIS, skater.pitch * noseDirection))
      .multiply(new Quaternion().setFromAxisAngle(X_AXIS, roll + balanceRoll));

    const tailLift = Math.abs(Math.sin(skater.pitch)) * 0.2;
    this.boardPosition.copy(skater.position);
    // The board is pulled up to the hand that holds it.
    this.boardPosition.y += skater.rideHeight + tailLift + skater.grabReach * GRAB_BOARD_LIFT;
  }

  updateBody(skater) {
    const push = skater.pushStance;
    const { facing } = skater;
    const yaw = skater.bodyYaw + push * PUSH_BODY_TURN * skater.stanceSign * facing;
    const frame = {
      along: new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)),
      up: Y_AXIS,
      chest: new Vector3(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(skater.stanceSign),
    };
    const legLength = lerp(HIP_HEIGHT.standing, HIP_HEIGHT.crouched, clamp(skater.crouch, 0, 1));
    // Falling to either side happens across the skating direction.
    const sideways = new Vector3(Math.sin(skater.heading), 0, Math.cos(skater.heading));

    const hips = this.boardPosition.clone();
    const forward = new Vector3(Math.cos(skater.heading), 0, -Math.sin(skater.heading));
    const strideHeight = samplePath(PUSH_HIP_PATH, skater.pushPhase ?? 0);
    hips.y += legLength + BODY.ankleHeight + push * strideHeight;
    // The weight rests on the front foot while the other one pushes.
    hips.addScaledVector(forward, push * 0.13);
    // In a powerslide the weight stays behind the board, against the speed.
    hips.addScaledVector(forward, -skater.skidStance * SKID_LEAN_BACK);
    hips.y -= skater.grabReach * GRAB_HIP_DROP;
    hips.addScaledVector(sideways, skater.lean * 0.22);
    hips.addScaledVector(frame.chest, -0.1 * skater.crouch);

    const feet = this.placeFeet(skater, frame);
    this.placeLegs(hips, feet, frame, skater.stanceSign);
    this.placeUpperBody(skater, hips, frame, sideways, push);
  }

  /** Returns the ankles as { front, back }; front is the skater's leading foot when not fakie. */
  placeFeet(skater, frame) {
    const { along, up, chest } = frame;
    const boardAlong = new Vector3(Math.cos(skater.bodyYaw), 0, -Math.sin(skater.bodyYaw));
    const facing = Math.cos(skater.bodyTurn + skater.spin) >= 0 ? 1 : -1;
    const slope = Math.sin(skater.pitch) * FOOT_SPACING * facing;
    const height = BODY.ankleHeight + DECK_THICKNESS;

    const front = offsetPoint(this.boardPosition, boardAlong, up, chest, FOOT_SPACING, height, 0);
    const back = offsetPoint(this.boardPosition, boardAlong, up, chest, -FOOT_SPACING, height, 0);
    front.y += slope;
    back.y -= slope;

    if (skater.flip) {
      // Feet lift clear of the turning board; the front foot kicks out to flick it.
      const lift = Math.sin(Math.PI * clamp(skater.flip.progress, 0, 1));
      front.y += 0.2 * lift;
      back.y += 0.16 * lift;
      const flick = Math.sin(Math.PI * clamp(skater.flip.progress * 2, 0, 1));
      const flickSide = Math.sign(FLIPS[skater.flip.id].roll);
      front.addScaledVector(chest, -0.16 * flick * flickSide).addScaledVector(along, 0.1 * flick);
    }
    if (skater.pushPhase !== null) {
      const pushing = facing > 0 ? back : front;
      this.placePushingFoot(skater, pushing);
    }
    return { front, back };
  }

  /** The foot steps down beside the board, sweeps back, swings behind and floats home. */
  placePushingFoot(skater, foot) {
    const phase = skater.pushPhase;
    const forward = new Vector3(Math.cos(skater.heading), 0, -Math.sin(skater.heading));
    const toeSide = new Vector3(Math.sin(skater.heading), 0, Math.cos(skater.heading));
    toeSide.multiplyScalar(skater.stanceSign * Math.cos(skater.bodyTurn));
    const stride = skater.position
      .clone()
      .addScaledVector(forward, samplePath(PUSH_FOOT_PATH.forward, phase))
      .addScaledVector(toeSide, samplePath(PUSH_FOOT_PATH.side, phase));
    stride.y += BODY.ankleHeight + samplePath(PUSH_FOOT_PATH.height, phase);
    foot.lerp(stride, pushWeight(phase));
  }

  placeLegs(hips, feet, frame, stanceSign) {
    const { along, up, chest } = frame;
    // Regular leads with the left foot, goofy with the right.
    const [frontSide, backSide] = stanceSign > 0 ? ['L', 'R'] : ['R', 'L'];
    const legs = [
      { side: frontSide, foot: feet.front, direction: 1 },
      { side: backSide, foot: feet.back, direction: -1 },
    ];
    for (const { side, foot, direction } of legs) {
      const hip = offsetPoint(hips, along, up, chest, BODY.hipHalfWidth * direction, 0, 0);
      const bend = chest.clone().addScaledVector(along, 0.45 * direction);
      const knee = solveLimb(hip, foot, BODY.thigh, BODY.shin, bend);
      this.setJoint(`hip${side}`, hip);
      this.setJoint(`knee${side}`, knee);
      this.setJoint(`foot${side}`, foot);
    }
  }

  /** The toe side edge of the board between the feet. */
  grabPoint({ along, up, chest }) {
    return offsetPoint(this.boardPosition, along, up, chest, -0.04, 0.03, 0.12);
  }

  placeUpperBody(skater, hips, frame, sideways, push) {
    const { along, chest, up } = frame;
    const { crouch, lean, stanceSign } = skater;
    const forward = new Vector3(Math.cos(skater.heading), 0, -Math.sin(skater.heading));

    const spine = up
      .clone()
      .addScaledVector(chest, 0.12 + crouch * 0.65 + skater.grabReach * 1.1)
      .addScaledVector(forward, push * 0.2 - skater.skidStance * 0.5)
      .addScaledVector(sideways, lean * 0.7)
      .normalize();
    const neck = hips.clone().addScaledVector(spine, BODY.spine);
    const head = neck.clone().addScaledVector(up, BODY.neckToHead).addScaledVector(chest, 0.04);
    // The eyes stay on where the board is going.
    const gaze = forward.clone().addScaledVector(chest, 0.45).normalize();
    gaze.y = -0.15;
    const face = head.clone().addScaledVector(gaze.normalize(), BODY.headToFace);
    this.setJoint('neck', neck);
    this.setJoint('head', head);
    this.setJoint('face', face);

    // Shoulders open slightly towards the skating direction.
    const facing = Math.sign(along.dot(forward)) || 1;
    const shoulderAxis = along
      .clone()
      .addScaledVector(chest, -0.3 * facing)
      // The shoulder of the grabbing hand reaches down and the other one rises.
      .addScaledVector(up, skater.grabReach * 0.55)
      .normalize();
    const ridingRaise = Math.max(crouch * 0.4, skater.skidStance * 0.85);
    const isBusy = skater.mode === 'ride' ? ridingRaise : 1;
    const swing = push * samplePath(PUSH_ARM_SWING, skater.pushPhase ?? 0);
    const raise = clamp(isBusy + Math.abs(lean), 0, 1.2);
    const [frontSide, backSide] = stanceSign > 0 ? ['L', 'R'] : ['R', 'L'];
    for (const [side, direction] of [
      [frontSide, 1],
      [backSide, -1],
    ]) {
      const shoulder = neck
        .clone()
        .addScaledVector(shoulderAxis, BODY.shoulderHalfWidth * direction)
        .addScaledVector(up, -0.06);
      const tilt = lean * sideways.dot(shoulderAxis) * direction;
      const hand = shoulder
        .clone()
        .addScaledVector(shoulderAxis, direction * lerp(0.16, 0.42, clamp(raise, 0, 1)))
        .addScaledVector(up, lerp(-0.48, -0.02, clamp(raise, 0, 1)) - tilt * 0.3)
        .addScaledVector(chest, 0.1)
        // Loose arms swing against the legs, as in walking.
        .addScaledVector(forward, -swing * direction * facing);
      if (direction === -1) hand.lerp(this.grabPoint(frame), skater.grabReach);
      else hand.addScaledVector(up, skater.grabReach * 0.2);
      const elbowBend = chest.clone().negate().addScaledVector(up, -0.6);
      const elbow = solveLimb(shoulder, hand, BODY.upperArm, BODY.foreArm, elbowBend);
      this.setJoint(`shoulder${side}`, shoulder);
      this.setJoint(`elbow${side}`, elbow);
      this.setJoint(`hand${side}`, hand);
    }
  }
}

/** How far the pushing foot has left the board: 0 on the board, 1 on its own path. */
function pushWeight(phase) {
  return Math.min(smoothstep(phase / 0.18), smoothstep((1 - phase) / 0.22));
}

/** Reads a path of [phase, value] points, easing from each point to the next. */
function samplePath(path, phase) {
  const next = path.findIndex(([pointPhase]) => pointPhase >= phase);
  if (next === -1) return path.at(-1)[1];
  if (next === 0) return path[0][1];
  const [startPhase, startValue] = path[next - 1];
  const [endPhase, endValue] = path[next];
  return lerp(startValue, endValue, smoothstep((phase - startPhase) / (endPhase - startPhase)));
}
