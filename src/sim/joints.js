// The skater's body as points. The animated pose, the ragdoll, replays and the network all use
// this same list, so a recorded or received body never needs to know how it was moved.

export const JOINT_NAMES = [
  'head',
  'face',
  'neck',
  'shoulderL',
  'shoulderR',
  'elbowL',
  'elbowR',
  'handL',
  'handR',
  'hipL',
  'hipR',
  'kneeL',
  'kneeR',
  'footL',
  'footR',
];

export const JOINT = Object.fromEntries(JOINT_NAMES.map((name, index) => [name, index]));
export const JOINT_COUNT = JOINT_NAMES.length;

export const BODY = {
  thigh: 0.45,
  shin: 0.45,
  upperArm: 0.29,
  foreArm: 0.27,
  spine: 0.5,
  neckToHead: 0.21,
  headToFace: 0.12,
  hipHalfWidth: 0.1,
  shoulderHalfWidth: 0.19,
  // The foot joint is the ankle.
  ankleHeight: 0.09,
};
