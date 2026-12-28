// A skater and board that can be put into any recorded, received or simulated frame.

import {
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';
import { BODY, JOINT } from '../sim/joints.js';
import { createBoardModel } from './boardModel.js';
import { createHead } from './headModel.js';
import { roundedBox } from './shapes.js';

const UP = new Vector3(0, 1, 0);

const LEG_WIDTHS = {
  extraBaggy: [0.21, 0.235],
  baggy: [0.17, 0.165],
  slim: [0.13, 0.1],
  shorts: [0.175, 0.09],
};
const PELVIS_WIDTHS = { extraBaggy: 0.37, baggy: 0.31, slim: 0.31, shorts: 0.31 };
const ARM_WIDTHS = {
  sweatshirt: [0.125, 0.115],
  hoodie: [0.125, 0.115],
  openShirt: [0.12, 0.088],
  tshirt: [0.12, 0.075],
  tank: [0.085, 0.075],
};
const TORSO_SIZES = {
  sweatshirt: [0.42, 0.25],
  hoodie: [0.42, 0.27],
  openShirt: [0.4, 0.23],
  tshirt: [0.4, 0.23],
  tank: [0.36, 0.21],
};
const LONG_SLEEVED_TOPS = ['sweatshirt', 'hoodie', 'openShirt'];
const SOCK_COLORS = { white: '#f4f1ea', black: '#23262b' };
// How far a limb goes past its joints, as a share of its width, so that no gap opens at a bend.
const LIMB_OVERLAP = 0.3;
const NECK_HEIGHT = BODY.spine / 2;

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
      padding: cloth('#23262b'),
      padCap: new MeshStandardMaterial({ color: '#4a4f55', roughness: 0.5 }),
      gold: new MeshStandardMaterial({ color: '#e8b93c', roughness: 0.3, metalness: 0.4 }),
      hair: cloth(look.hairColor),
      hat: cloth(look.hatColor),
      eye: new MeshStandardMaterial({ color: '#2a2523', roughness: 0.4 }),
    };
    this.limbs = [];
    this.addArms(look);
    this.addLegs(look);
    this.pads = [];
    if (look.extra === 'pads') this.addPads(look);
    this.torso = this.createTorso(look);
    this.pelvis = roundedBox(PELVIS_WIDTHS[look.bottoms], 0.2, 0.21, this.materials.bottoms);
    this.head = createHead(look, this.materials);
    this.shoes = { L: this.createShoe(), R: this.createShoe() };
    this.object.add(this.board, this.torso, this.pelvis, this.head, this.shoes.L, this.shoes.R);
    this.object.traverse((part) => {
      if (part.isMesh) part.castShadow = true;
    });
  }

  /** `cut` is how much is left out from the lower end. */
  addLimb(from, to, length, width, material, cut = 0) {
    const mesh = roundedBox(width, length + 2 * width * LIMB_OVERLAP - cut, width, material);
    mesh.geometry.translate(0, cut / 2, 0);
    this.object.add(mesh);
    this.limbs.push({ mesh, from: JOINT[from], to: JOINT[to] });
  }

  addArms(look) {
    const { skin, top } = this.materials;
    const [upperWidth, lowerWidth] = ARM_WIDTHS[look.top];
    const upperMaterial = look.top === 'tank' ? skin : top;
    const lowerMaterial = LONG_SLEEVED_TOPS.includes(look.top) ? top : skin;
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
    const isShort = look.bottoms === 'shorts';
    const lowerMaterial = isShort ? skin : bottoms;
    // Long trousers end above the ankle when there are socks to be seen.
    const HEM_HEIGHT = 0.075;
    const hasSocks = look.socks !== 'none';
    const cut = hasSocks && !isShort ? HEM_HEIGHT + lowerWidth * LIMB_OVERLAP : 0;
    for (const side of ['L', 'R']) {
      this.addLimb(`hip${side}`, `knee${side}`, BODY.thigh, upperWidth, bottoms);
      this.addLimb(`knee${side}`, `foot${side}`, BODY.shin, lowerWidth, lowerMaterial, cut);
      if (hasSocks) this.addSock(side, cloth(SOCK_COLORS[look.socks]));
    }
  }

  addSock(side, material) {
    // Wider than a bare shin but narrower than the slimmest trousers.
    const WIDTH = 0.096;
    const HEIGHT = 0.19;
    const cut = BODY.shin + WIDTH * LIMB_OVERLAP - HEIGHT;
    const sock = roundedBox(WIDTH, HEIGHT + WIDTH * LIMB_OVERLAP, WIDTH, material);
    sock.geometry.translate(0, -cut / 2, 0);
    this.object.add(sock);
    this.limbs.push({ mesh: sock, from: JOINT[`knee${side}`], to: JOINT[`foot${side}`] });
  }

  addPads(look) {
    const elbowWidth = Math.max(...ARM_WIDTHS[look.top]);
    const kneeWidth = Math.max(...LEG_WIDTHS[look.bottoms]);
    for (const side of ['L', 'R']) {
      // Straight elbows point backwards and straight knees forwards.
      this.addPad(`shoulder${side}`, `elbow${side}`, `hand${side}`, elbowWidth, -1);
      this.addPad(`hip${side}`, `knee${side}`, `foot${side}`, kneeWidth, 1);
    }
  }

  /** The pad's hard cap points along z. */
  addPad(from, bend, to, limbWidth, straightDirection) {
    const pad = new Group();
    const width = limbWidth + 0.02;
    const cap = roundedBox(width * 0.75, 0.11, 0.045, this.materials.padCap, 0.02);
    cap.position.z = width / 2;
    pad.add(roundedBox(width, 0.15, width, this.materials.padding), cap);
    this.object.add(pad);
    const joints = { from: JOINT[from], bend: JOINT[bend], to: JOINT[to] };
    this.pads.push({ pad, ...joints, straightDirection });
  }

  /** The torso's origin is halfway between the hips and the neck. */
  createTorso(look) {
    const torso = new Group();
    const [width, depth] = TORSO_SIZES[look.top];
    const isOpen = look.top === 'openShirt';
    const bodyMaterial = isOpen ? this.materials.skin : this.materials.top;
    torso.add(roundedBox(width, BODY.spine + 0.1, depth, bodyMaterial, 0.09));
    const neck = new Mesh(new CylinderGeometry(0.055, 0.06, 0.16, 12), this.materials.skin);
    neck.position.y = NECK_HEIGHT + 0.08;
    torso.add(neck);
    if (look.top === 'hoodie') {
      const hood = roundedBox(0.27, 0.13, 0.14, this.materials.top, 0.06);
      hood.position.set(0, NECK_HEIGHT + 0.02, -0.12);
      const pocket = roundedBox(0.24, 0.13, 0.05, this.materials.top, 0.02);
      pocket.position.set(0, -0.13, depth / 2);
      torso.add(hood, pocket);
    }
    if (isOpen) this.addOpenShirt(torso, width, depth);
    if (look.extra === 'necklace') this.addNecklace(torso, depth);
    if (look.extra === 'backpack') this.addBackpack(torso, depth);
    return torso;
  }

  /** An unbuttoned shirt on bare skin: a back, and two fronts with a gap between them. */
  addOpenShirt(torso, width, depth) {
    const { top } = this.materials;
    const HEIGHT = BODY.spine + 0.14;
    const back = roundedBox(width + 0.03, HEIGHT, depth * 0.75, top, 0.08);
    back.position.set(0, -0.015, -depth * 0.17);
    torso.add(back);
    for (const side of [1, -1]) {
      const front = roundedBox(0.15, HEIGHT, 0.14, top, 0.055);
      front.position.set(side * 0.14, -0.015, depth / 2 - 0.05);
      const collar = roundedBox(0.045, 0.1, 0.13, top, 0.016);
      collar.position.set(side * 0.08, NECK_HEIGHT + 0.055, 0.035);
      collar.rotation.z = side * 0.5;
      torso.add(front, collar);
    }
  }

  addBackpack(torso, depth) {
    const { padding } = this.materials;
    const bag = roundedBox(0.31, 0.4, 0.16, padding, 0.06);
    bag.position.set(0, 0.01, -depth / 2 - 0.07);
    const pocket = roundedBox(0.23, 0.17, 0.06, padding, 0.025);
    pocket.position.set(0, -0.08, -depth / 2 - 0.155);
    torso.add(bag, pocket);
    for (const side of [1, -1]) {
      // A strap goes around the shoulder, so it is a little deeper and higher than the torso.
      const strap = roundedBox(0.045, 0.42, depth + 0.03, padding, 0.02);
      strap.position.set(side * 0.115, NECK_HEIGHT - 0.145, 0);
      torso.add(strap);
    }
  }

  addNecklace(torso, depth) {
    const { gold } = this.materials;
    // One half of the chain from the back of the neck over the collarbone to the chest, following
    // the rounded surface of the torso.
    const half = [
      [0.075, NECK_HEIGHT + 0.065, -0.02],
      [0.092, NECK_HEIGHT + 0.053, depth / 2 - 0.065],
      [0.075, NECK_HEIGHT + 0.015, depth / 2 - 0.007],
      [0.045, NECK_HEIGHT - 0.045, depth / 2 + 0.006],
    ].map((point) => new Vector3(...point));
    const otherHalf = half.map(({ x, y, z }) => new Vector3(-x, y, z)).reverse();
    const nape = new Vector3(0, NECK_HEIGHT + 0.07, -0.07);
    const bottom = new Vector3(0, NECK_HEIGHT - 0.08, depth / 2 + 0.006);
    const path = new CatmullRomCurve3([nape, ...half, bottom, ...otherHalf], true);
    const chain = new Mesh(new TubeGeometry(path, 48, 0.008, 8, true), gold);
    const pendant = new Mesh(new SphereGeometry(0.022, 12, 10), gold);
    pendant.position.set(0, NECK_HEIGHT - 0.1, depth / 2 + 0.006);
    torso.add(chain, pendant);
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
    this.placePads(joint, chest);
    this.placeShoes(joint, hipFront);

    this.board.position.fromArray(frame.boardPosition);
    this.board.quaternion.fromArray(frame.boardQuaternion);
    this.placeNameTag(head);
  }

  placePads(joint, chest) {
    // Metres. Only a nearly straight limb, whose bend has no clear direction, follows the chest.
    const CHEST_INFLUENCE = 0.02;
    for (const { pad, from, bend, to, straightDirection } of this.pads) {
      const [start, middle, end] = [joint(from), joint(bend), joint(to)];
      const outward = middle.clone().addScaledVector(start, -0.5).addScaledVector(end, -0.5);
      const chestDirection = chest.clone().normalize();
      outward.addScaledVector(chestDirection, straightDirection * CHEST_INFLUENCE);
      pad.position.copy(middle);
      orient(pad, start.sub(end), outward);
    }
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
