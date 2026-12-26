// A skater and board that can be put into any recorded, received or simulated frame.

import {
  CanvasTexture,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BODY, JOINT } from '../sim/joints.js';
import { createBoardModel } from './boardModel.js';

const UP = new Vector3(0, 1, 0);
const ROUNDING_SEGMENTS = 3;

const LEG_WIDTHS = {
  extraBaggy: [0.21, 0.235],
  baggy: [0.17, 0.165],
  slim: [0.13, 0.1],
  shorts: [0.175, 0.09],
};
const PELVIS_WIDTHS = { extraBaggy: 0.37, baggy: 0.31, slim: 0.31, shorts: 0.31 };
const ARM_WIDTHS = { hoodie: [0.125, 0.115], tshirt: [0.12, 0.075], tank: [0.085, 0.075] };
const TORSO_SIZES = { hoodie: [0.42, 0.27], tshirt: [0.4, 0.23], tank: [0.36, 0.21] };
const HEAD_SIZE = [0.215, 0.26, 0.23];

function roundedBox(
  width,
  height,
  depth,
  material,
  radius = Math.min(width, height, depth) * 0.35,
) {
  const geometry = new RoundedBoxGeometry(width, height, depth, ROUNDING_SEGMENTS, radius);
  return new Mesh(geometry, material);
}

const cloth = (color) => new MeshStandardMaterial({ color, roughness: 0.92 });

/** A rotation whose y axis is `up` and whose z axis is as close to `forward` as possible. */
function orient(object, up, forward) {
  const y = up.clone().normalize();
  const z = forward.clone().addScaledVector(y, -forward.dot(y));
  if (z.lengthSq() < 1e-6) z.set(y.y, y.z, y.x);
  z.normalize();
  const x = new Vector3().crossVectors(y, z);
  object.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

export class SkaterModel {
  constructor(look) {
    this.object = new Group();
    this.setLook(look);
  }

  setLook(look) {
    this.clear();
    this.board = createBoardModel(look);
    this.materials = {
      skin: new MeshStandardMaterial({ color: look.skin, roughness: 0.75 }),
      top: cloth(look.topColor),
      bottoms: cloth(look.bottomsColor),
      shoes: cloth(look.shoesColor),
      sole: cloth('#f1eee6'),
      hair: cloth(look.hairColor),
      hat: cloth(look.hatColor),
      eye: new MeshStandardMaterial({ color: '#2a2523', roughness: 0.4 }),
    };
    this.limbs = [];
    this.addArms(look);
    this.addLegs(look);
    this.torso = this.createTorso(look);
    this.pelvis = roundedBox(PELVIS_WIDTHS[look.bottoms], 0.2, 0.21, this.materials.bottoms);
    this.head = this.createHead(look);
    this.shoes = { L: this.createShoe(), R: this.createShoe() };
    this.object.add(this.board, this.torso, this.pelvis, this.head, this.shoes.L, this.shoes.R);
    this.object.traverse((part) => {
      if (part.isMesh) part.castShadow = true;
    });
  }

  addLimb(from, to, length, width, material) {
    const OVERLAP = 0.6;
    const mesh = roundedBox(width, length + width * OVERLAP, width, material);
    this.object.add(mesh);
    this.limbs.push({ mesh, from: JOINT[from], to: JOINT[to] });
  }

  addArms(look) {
    const { skin, top } = this.materials;
    const [upperWidth, lowerWidth] = ARM_WIDTHS[look.top];
    const upperMaterial = look.top === 'tank' ? skin : top;
    const lowerMaterial = look.top === 'hoodie' ? top : skin;
    this.hands = [];
    for (const side of ['L', 'R']) {
      this.addLimb(`shoulder${side}`, `elbow${side}`, BODY.upperArm, upperWidth, upperMaterial);
      this.addLimb(`elbow${side}`, `hand${side}`, BODY.foreArm, lowerWidth, lowerMaterial);
      const hand = new Mesh(new SphereGeometry(0.052, 12, 10), skin);
      this.object.add(hand);
      this.hands.push({ mesh: hand, joint: JOINT[`hand${side}`] });
    }
  }

  addLegs(look) {
    const { skin, bottoms } = this.materials;
    const [upperWidth, lowerWidth] = LEG_WIDTHS[look.bottoms];
    const lowerMaterial = look.bottoms === 'shorts' ? skin : bottoms;
    for (const side of ['L', 'R']) {
      this.addLimb(`hip${side}`, `knee${side}`, BODY.thigh, upperWidth, bottoms);
      this.addLimb(`knee${side}`, `foot${side}`, BODY.shin, lowerWidth, lowerMaterial);
    }
  }

  /** The torso's origin is halfway between the hips and the neck. */
  createTorso(look) {
    const torso = new Group();
    const [width, depth] = TORSO_SIZES[look.top];
    torso.add(roundedBox(width, BODY.spine + 0.1, depth, this.materials.top, 0.09));
    const neck = new Mesh(new CylinderGeometry(0.055, 0.06, 0.16, 12), this.materials.skin);
    neck.position.y = BODY.spine / 2 + 0.08;
    torso.add(neck);
    if (look.top === 'hoodie') {
      const hood = roundedBox(0.27, 0.13, 0.14, this.materials.top, 0.06);
      hood.position.set(0, BODY.spine / 2 + 0.02, -0.12);
      const pocket = roundedBox(0.24, 0.13, 0.05, this.materials.top, 0.02);
      pocket.position.set(0, -0.13, depth / 2);
      torso.add(hood, pocket);
    }
    return torso;
  }

  createHead(look) {
    const head = new Group();
    head.add(roundedBox(...HEAD_SIZE, this.materials.skin, 0.09));
    for (const side of [1, -1]) {
      const eye = new Mesh(new SphereGeometry(0.016, 10, 8), this.materials.eye);
      eye.position.set(side * 0.05, 0.015, HEAD_SIZE[2] / 2 - 0.004);
      head.add(eye);
    }
    const nose = roundedBox(0.032, 0.045, 0.04, this.materials.skin, 0.014);
    nose.position.set(0, -0.022, HEAD_SIZE[2] / 2 + 0.006);
    head.add(nose);
    this.addHair(head, look);
    this.addHat(head, look);
    return head;
  }

  addHair(head, look) {
    if (look.hair === 'none') return;
    const { hair } = this.materials;
    const isCovered = look.hat !== 'none';
    if (look.hair === 'mohawk') {
      if (isCovered) return;
      const crest = roundedBox(0.045, 0.13, 0.27, hair, 0.02);
      crest.position.set(0, 0.15, -0.02);
      head.add(crest);
      return;
    }
    const back = look.hair === 'long' ? 0.3 : 0.16;
    const backHair = roundedBox(0.235, back, 0.09, hair, 0.04);
    backHair.position.set(0, 0.09 - back / 2, -0.09);
    head.add(backHair);
    if (isCovered) return;
    const crown = roundedBox(0.235, 0.1, 0.25, hair, 0.048);
    crown.position.set(0, 0.105, -0.006);
    head.add(crown);
  }

  addHat(head, look) {
    if (look.hat === 'none') return;
    const { hat } = this.materials;
    const radius = look.hat === 'helmet' ? 0.158 : 0.137;
    const dome = new Mesh(new SphereGeometry(radius, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), hat);
    dome.position.y = 0.05;
    dome.scale.y = look.hat === 'beanie' ? 1.05 : 0.88;
    head.add(dome);
    if (look.hat === 'beanie') {
      const fold = new Mesh(new CylinderGeometry(radius + 0.007, radius + 0.007, 0.05, 22), hat);
      fold.position.y = 0.065;
      head.add(fold);
    }
    if (look.hat === 'cap') {
      const brim = roundedBox(0.2, 0.014, 0.15, hat, 0.006);
      brim.position.set(0, 0.062, 0.17);
      head.add(brim);
    }
  }

  /** The shoe's origin is the ankle, and the toes point along z. */
  createShoe() {
    const shoe = new Group();
    const upper = roundedBox(0.1, 0.085, 0.26, this.materials.shoes, 0.038);
    upper.position.set(0, -0.035, 0.05);
    const sole = roundedBox(0.105, 0.022, 0.27, this.materials.sole, 0.01);
    sole.position.set(0, -0.078, 0.05);
    shoe.add(upper, sole);
    return shoe;
  }

  applyFrame(frame) {
    const joint = (index) => new Vector3().fromArray(frame.joints, index * 3);
    const middle = (a, b) => joint(a).add(joint(b)).multiplyScalar(0.5);

    const hips = middle(JOINT.hipL, JOINT.hipR);
    const neck = joint(JOINT.neck);
    const spine = neck.clone().sub(hips);
    const shoulders = joint(JOINT.shoulderL).sub(joint(JOINT.shoulderR));
    const chest = new Vector3().crossVectors(shoulders, spine);
    const hipLine = joint(JOINT.hipL).sub(joint(JOINT.hipR));
    const hipFront = new Vector3().crossVectors(hipLine, spine);

    this.torso.position.copy(hips).add(neck).multiplyScalar(0.5);
    orient(this.torso, spine, chest);
    this.pelvis.position.copy(hips);
    orient(this.pelvis, spine.clone().normalize().add(UP), hipFront);

    const head = joint(JOINT.head);
    this.head.position.copy(head);
    orient(this.head, head.clone().sub(neck), joint(JOINT.face).sub(head));

    for (const { mesh, from, to } of this.limbs) {
      const [start, end] = [joint(from), joint(to)];
      mesh.position.copy(start).add(end).multiplyScalar(0.5);
      orient(mesh, start.sub(end), chest);
    }
    for (const { mesh, joint: index } of this.hands) mesh.position.copy(joint(index));
    this.placeShoes(joint, hipFront);

    this.board.position.fromArray(frame.boardPosition);
    this.board.quaternion.fromArray(frame.boardQuaternion);
    this.placeNameTag(head);
  }

  placeShoes(joint, hipFront) {
    // Ankles bend, so the sole stays flatter than the shin.
    const SHIN_INFLUENCE = 0.35;
    for (const side of ['L', 'R']) {
      const ankle = joint(JOINT[`foot${side}`]);
      const shin = joint(JOINT[`knee${side}`]).sub(ankle).normalize();
      this.shoes[side].position.copy(ankle);
      orient(this.shoes[side], shin.multiplyScalar(SHIN_INFLUENCE).add(UP), hipFront);
    }
  }

  setNameTag(name) {
    if (this.nameTag) {
      disposeTree(this.nameTag);
      this.object.remove(this.nameTag);
    }
    this.nameTag = createNameTag(name);
    this.object.add(this.nameTag);
  }

  placeNameTag(head) {
    this.nameTag?.position.copy(head).add(new Vector3(0, 0.42, 0));
  }

  clear() {
    disposeTree(this.object);
    this.object.clear();
    this.nameTag = null;
  }
}

function createNameTag(name) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  context.font = '600 52px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineWidth = 10;
  context.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  context.strokeText(name, 256, 48);
  context.fillStyle = '#33383b';
  context.fillText(name, 256, 48);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const tag = new Sprite(new SpriteMaterial({ map: texture, depthWrite: false }));
  tag.scale.set(1.3, 0.244, 1);
  return tag;
}

/** Graphics memory is not garbage collected, so a replaced model has to be freed by hand. */
function disposeTree(root) {
  root.traverse((part) => {
    part.geometry?.dispose();
    for (const material of [part.material].flat()) {
      material?.map?.dispose();
      material?.dispose();
    }
  });
}
