// The skater's head with its hair and headwear. The origin is the middle of the head, and the face
// looks along z.

import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  SphereGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { roundedBox } from './shapes.js';

const HEAD_SIZE = [0.215, 0.26, 0.23];
const HELMET_RADIUS = 0.158;
const HAT_RADIUS = 0.137;
const DOME_HEIGHT = 0.05;

// Rows of curls from the top of the head to the shoulders. `gap` is the angle that is left open
// on both sides of the nose, so that the face can be seen.
const CURL_ROWS = [
  { y: 0.145, radius: 0.045, count: 6, gap: 0 },
  { y: 0.115, radius: 0.1, count: 12, gap: 0 },
  { y: 0.06, radius: 0.122, count: 11, gap: 0.75 },
  { y: 0, radius: 0.127, count: 10, gap: 1.05 },
  { y: -0.06, radius: 0.13, count: 10, gap: 1.1 },
  { y: -0.12, radius: 0.135, count: 10, gap: 1.1 },
  { y: -0.175, radius: 0.135, count: 9, gap: 1.2 },
];
const CURL_SIZE = 0.043;

/** `materials` are those of the skater: skin, eye, hair and hat. */
export function createHead(look, materials) {
  const head = new Group();
  head.add(roundedBox(...HEAD_SIZE, materials.skin, 0.09));
  for (const side of [1, -1]) {
    const eye = new Mesh(new SphereGeometry(0.016, 10, 8), materials.eye);
    eye.position.set(side * 0.05, 0.015, HEAD_SIZE[2] / 2 - 0.004);
    head.add(eye);
  }
  const nose = roundedBox(0.032, 0.045, 0.04, materials.skin, 0.014);
  nose.position.set(0, -0.022, HEAD_SIZE[2] / 2 + 0.006);
  head.add(nose);
  const isCovered = look.hat !== 'none';
  HAIR_STYLES[look.hair](head, materials.hair, isCovered);
  addHat(head, look.hat, materials.hat);
  return head;
}

// --- Hair ---------------------------------------------------------------------------------------

// Each style adds itself to the head. Under headwear only the hair below it is made.
const HAIR_STYLES = {
  none: () => {},
  short: (head, hair, isCovered) => addStraightHair(head, hair, isCovered, 0.16),
  medium: addMiddlePartedHair,
  long: (head, hair, isCovered) => addStraightHair(head, hair, isCovered, 0.3),
  extraLong: addExtraLongHair,
  curly: addCurls,
  dreadlocks: addDreadlocks,
  mohawk: addMohawk,
};

function addStraightHair(head, hair, isCovered, length) {
  addBackHair(head, hair, length);
  if (isCovered) return;
  const crown = roundedBox(0.235, 0.1, 0.25, hair, 0.048);
  crown.position.set(0, 0.105, -0.006);
  head.add(crown);
}

function addBackHair(head, hair, length) {
  const back = roundedBox(0.235, length, 0.09, hair, 0.04);
  back.position.set(0, 0.09 - length / 2, -0.09);
  head.add(back);
}

function addMiddlePartedHair(head, hair, isCovered) {
  addBackHair(head, hair, 0.24);
  for (const side of [1, -1]) {
    const overEar = roundedBox(0.045, 0.2, 0.15, hair, 0.02);
    overEar.position.set(side * 0.112, 0, -0.015);
    head.add(overEar);
    if (isCovered) continue;
    // The halves slope down from the parting, which leaves a groove between them.
    const half = roundedBox(0.135, 0.085, 0.25, hair, 0.038);
    half.position.set(side * 0.064, 0.112, -0.006);
    half.rotation.z = side * -0.25;
    const fringe = roundedBox(0.05, 0.15, 0.035, hair, 0.016);
    fringe.position.set(side * 0.085, 0.06, 0.112);
    fringe.rotation.z = side * 0.35;
    head.add(half, fringe);
  }
}

function addExtraLongHair(head, hair, isCovered) {
  addStraightHair(head, hair, isCovered, 0.3);
  // The lower part hangs behind the back instead of inside it.
  const overBack = roundedBox(0.235, 0.34, 0.07, hair, 0.032);
  overBack.position.set(0, -0.22, -0.115);
  overBack.rotation.x = 0.15;
  head.add(overBack);
  for (const side of [1, -1]) {
    const lock = roundedBox(0.05, 0.31, 0.12, hair, 0.022);
    lock.position.set(side * 0.112, -0.08, -0.035);
    head.add(lock);
  }
}

function addCurls(head, hair, isCovered) {
  const rows = CURL_ROWS.filter(({ y }) => !isCovered || y < DOME_HEIGHT);
  const curls = rows.flatMap(({ y, radius, count, gap }, row) => {
    const step = (2 * (Math.PI - gap)) / count;
    return Array.from({ length: count }, (_, index) => {
      // Every other row is higher and wider at every other curl, so that no rows can be seen.
      const isRaised = (index + row) % 2 === 0;
      const angle = gap + (index + 0.5) * step;
      const distance = radius + (isRaised ? 0.008 : -0.004);
      const curl = new SphereGeometry(CURL_SIZE, 10, 8);
      return curl.translate(
        Math.sin(angle) * distance,
        y + (isRaised ? 0.01 : -0.01),
        Math.cos(angle) * distance,
      );
    });
  });
  addMerged(head, curls, hair);
}

function addDreadlocks(head, hair, isCovered) {
  const COUNT = 20;
  const THICKNESS = 0.017;
  // The angle on both sides of the nose where the locks are short enough to show the face.
  const FACE_ANGLE = 0.95;
  // Short hair below the locks hides the scalp between them.
  addStraightHair(head, hair, isCovered, 0.16);
  const locks = Array.from({ length: COUNT }, (_, index) => {
    const angle = ((index + 0.5) / COUNT) * 2 * Math.PI;
    const isOverFace = Math.min(angle, 2 * Math.PI - angle) < FACE_ANGLE;
    if (isOverFace && isCovered) return [];
    // Uneven lengths look more natural.
    const end = isOverFace ? 0.06 : -0.15 - (index % 3) * 0.025;
    const pointAt = (distance, y) =>
      new Vector3(Math.sin(angle) * distance, y, Math.cos(angle) * distance);
    const overCrown = isCovered ? [] : [pointAt(0.025, 0.16), pointAt(0.09, 0.153)];
    const hanging = [pointAt(0.132, DOME_HEIGHT + 0.045), pointAt(0.142, end)];
    const path = new CatmullRomCurve3([...overCrown, ...hanging]);
    const tip = new SphereGeometry(THICKNESS, 8, 6).translate(...hanging.at(-1));
    return [new TubeGeometry(path, 12, THICKNESS, 8), tip];
  });
  addMerged(head, locks.flat(), hair);
}

/** Adds many shapes as one mesh, because dozens of separate ones would be slow to draw. */
function addMerged(head, geometries, material) {
  head.add(new Mesh(mergeGeometries(geometries), material));
  for (const geometry of geometries) geometry.dispose();
}

function addMohawk(head, hair, isCovered) {
  if (isCovered) return;
  const crest = roundedBox(0.045, 0.13, 0.27, hair, 0.02);
  crest.position.set(0, 0.15, -0.02);
  head.add(crest);
}

// --- Headwear -----------------------------------------------------------------------------------

function addHat(head, style, material) {
  if (style === 'none') return;
  const isHelmet = style === 'helmet' || style === 'visorHelmet';
  const radius = isHelmet ? HELMET_RADIUS : HAT_RADIUS;
  const domeGeometry = new SphereGeometry(radius, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const dome = new Mesh(domeGeometry, material);
  dome.position.y = DOME_HEIGHT;
  dome.scale.y = style === 'beanie' ? 1.05 : 0.88;
  head.add(dome);
  if (style === 'beanie') {
    const fold = new Mesh(new CylinderGeometry(radius + 0.007, radius + 0.007, 0.05, 22), material);
    fold.position.y = 0.065;
    head.add(fold);
  }
  if (style === 'bandana') addKnot(head, material);
  if (style === 'cap') addBrim(head, material, 0.2, 0.15, 0.17);
  if (style === 'visorHelmet') addBrim(head, material, 0.19, 0.09, 0.165);
}

/** The knot of a bandana at the back of the head, and the two ends hanging from it. */
function addKnot(head, material) {
  const knot = roundedBox(0.05, 0.04, 0.04, material);
  knot.position.set(0, 0.055, -0.15);
  head.add(knot);
  for (const side of [1, -1]) {
    const end = roundedBox(0.04, 0.13, 0.014, material, 0.006);
    end.position.set(side * 0.03, -0.01, -0.158);
    end.rotation.z = side * 0.35;
    head.add(end);
  }
}

function addBrim(head, material, width, depth, z) {
  const brim = roundedBox(width, 0.014, depth, material, 0.006);
  brim.position.set(0, 0.062, z);
  head.add(brim);
}
