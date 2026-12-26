// One moment of a skater packed into 16-bit integers. Replays store these and the network sends
// them, so both show exactly the same body.

import { JOINT_COUNT } from '../sim/joints.js';

const POSITION_SCALE = 500; // 2 mm steps, reaching 65 m either way
const QUATERNION_SCALE = 32767;
const SPEED_SCALE = 1000;
const INT16_MAX = 32767;

// 'rail' is the wooden deck sliding on the rail and 'truck' the metal trucks grinding on it. Saved
// replays store the index, so new ones go to the end.
export const SURFACES = ['air', 'ground', 'rail', 'truck', 'powerslide'];

const JOINT_VALUES = JOINT_COUNT * 3;
const BOARD_POSITION = JOINT_VALUES;
const BOARD_QUATERNION = BOARD_POSITION + 3;
const SPEED = BOARD_QUATERNION + 4;
const SURFACE = SPEED + 1;
export const FRAME_LENGTH = SURFACE + 1;
export const FRAME_BYTES = FRAME_LENGTH * Int16Array.BYTES_PER_ELEMENT;

const quantize = (value, scale) =>
  Math.max(-INT16_MAX, Math.min(INT16_MAX, Math.round(value * scale)));

/** An unpacked frame that can be drawn. */
export function createFrame() {
  return {
    joints: new Float32Array(JOINT_VALUES),
    boardPosition: [0, 0, 0],
    boardQuaternion: [0, 0, 0, 1],
    speed: 0,
    surface: 'air',
  };
}

export function packFrame(skater, target, offset = 0) {
  const { joints, boardPosition, boardQuaternion } = skater.pose;
  joints.forEach((value, i) => {
    target[offset + i] = quantize(value, POSITION_SCALE);
  });
  boardPosition.toArray().forEach((value, i) => {
    target[offset + BOARD_POSITION + i] = quantize(value, POSITION_SCALE);
  });
  boardQuaternion.toArray().forEach((value, i) => {
    target[offset + BOARD_QUATERNION + i] = quantize(value, QUATERNION_SCALE);
  });
  target[offset + SPEED] = quantize(skater.speed, SPEED_SCALE);
  target[offset + SURFACE] = SURFACES.indexOf(skater.surface);
}

/** Unpacks the moment between two packed frames; `amount` goes from 0 to 1. */
export function unpackBetween(data, offsetA, offsetB, amount, frame) {
  const mix = (index, scale) => {
    const from = data[offsetA + index];
    return (from + (data[offsetB + index] - from) * amount) / scale;
  };
  for (let i = 0; i < JOINT_VALUES; i++) frame.joints[i] = mix(i, POSITION_SCALE);
  for (let i = 0; i < 3; i++) frame.boardPosition[i] = mix(BOARD_POSITION + i, POSITION_SCALE);
  mixQuaternion(data, offsetA + BOARD_QUATERNION, offsetB + BOARD_QUATERNION, amount, frame);
  frame.speed = mix(SPEED, SPEED_SCALE);
  frame.surface = SURFACES[data[offsetA + SURFACE]] ?? 'air';
  return frame;
}

/** Normalised linear blend: frames are so close together that it matches a true slerp. */
function mixQuaternion(data, a, b, amount, frame) {
  let dot = 0;
  for (let i = 0; i < 4; i++) dot += data[a + i] * data[b + i];
  const sign = dot < 0 ? -1 : 1; // q and -q are the same rotation; take the short way
  const mixed = [0, 1, 2, 3].map((i) => data[a + i] * (1 - amount) + data[b + i] * sign * amount);
  const length = Math.hypot(...mixed) || 1;
  for (let i = 0; i < 4; i++) frame.boardQuaternion[i] = mixed[i] / length;
}
