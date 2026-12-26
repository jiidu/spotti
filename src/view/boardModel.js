// A skateboard model for a look. x runs along the board, y is up from the deck.

import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
} from 'three';
import { drawDeckGraphic } from './deckGraphics.js';

const DECK = { length: 0.82, thickness: 0.013, kickStart: 0.27, kickHeight: 0.06 };
const DECK_WIDTHS = { slim: 0.2, street: 0.21, wide: 0.225, oldschool: 0.255 };
const TRUCK_HEIGHTS = { low: 0.045, mid: 0.052, high: 0.06, heavy: 0.052 };
const WHEEL_RADII = { 50: 0.026, 53: 0.028, 56: 0.031, 60: 0.035 };
const TRUCK_DISTANCE = 0.2;
const MAPLE = '#d9b382';

export function createBoardModel(look) {
  const board = new Group();
  board.add(createDeck(look));
  for (const direction of [1, -1]) board.add(createTruck(look, direction));
  board.traverse((part) => {
    part.castShadow = true;
  });
  return board;
}

function createDeck(look) {
  const width = DECK_WIDTHS[look.deck];
  const geometry = new BoxGeometry(DECK.length, DECK.thickness, width, 48, 1, 6);
  shapeDeck(geometry, width, look.deck === 'oldschool');

  const wood = new MeshStandardMaterial({ color: MAPLE, roughness: 0.7 });
  const grip = new MeshStandardMaterial({ color: look.gripColor, roughness: 1 });
  const bottom = new MeshStandardMaterial({ map: createGraphicTexture(look), roughness: 0.4 });
  // The order of the box's sides: +x, -x, top, bottom, +z, -z.
  return new Mesh(geometry, [wood, wood, grip, bottom, wood, wood]);
}

/** Bends a box into a deck: round ends, raised nose and tail. */
function shapeDeck(geometry, width, isOldSchool) {
  const positions = geometry.attributes.position;
  const halfLength = DECK.length / 2;
  const roundStart = halfLength - width / 2;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const distance = Math.abs(x);
    const intoEnd = Math.max(0, (distance - roundStart) / (width / 2));
    // An old school deck has a square tail and a pointed nose.
    const roundness = isOldSchool ? (x > 0 ? 1.4 : 6) : 2;
    const widthLeft = Math.max(0.02, 1 - intoEnd ** roundness) ** (1 / roundness);
    positions.setZ(i, positions.getZ(i) * widthLeft);

    const intoKick = Math.max(0, (distance - DECK.kickStart) / (halfLength - DECK.kickStart));
    positions.setY(i, positions.getY(i) + DECK.kickHeight * intoKick ** 1.4);
  }
  geometry.computeVertexNormals();
}

function createGraphicTexture(look) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  drawDeckGraphic(canvas, look.graphic, look.deckColor, look.graphicColor);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function createTruck(look, direction) {
  const truck = new Group();
  const height = TRUCK_HEIGHTS[look.trucks];
  const width = DECK_WIDTHS[look.deck];
  const isHeavy = look.trucks === 'heavy';
  const metal = new MeshStandardMaterial({
    color: look.trucksColor,
    roughness: 0.35,
    metalness: 0.5,
  });
  const urethane = new MeshStandardMaterial({ color: look.wheelsColor, roughness: 0.6 });

  const base = new Mesh(new BoxGeometry(0.08, 0.012, 0.055), metal);
  base.position.y = -0.012;
  const hanger = new Mesh(
    new BoxGeometry(isHeavy ? 0.045 : 0.03, height * 0.7, width * 0.62),
    metal,
  );
  hanger.position.y = -height * 0.65;
  const axle = new Mesh(new CylinderGeometry(0.005, 0.005, width + 0.02, 8), metal);
  axle.rotation.x = Math.PI / 2;
  axle.position.y = -height;
  truck.add(base, hanger, axle);

  const radius = WHEEL_RADII[look.wheels];
  for (const side of [1, -1]) {
    const wheel = new Mesh(new CylinderGeometry(radius, radius, 0.034, 18), urethane);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(0, -height, side * (width / 2 - 0.012));
    truck.add(wheel);
  }
  truck.position.x = direction * TRUCK_DISTANCE;
  return truck;
}
