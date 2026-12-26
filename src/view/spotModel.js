// The 3D model of the spot, built from the same numbers the simulation uses.

import {
  BoxGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { RAIL, railHeight, SPOT } from '../sim/spot.js';

const FOUNDATION_DEPTH = 5;
const CONCRETE_COLORS = { runway: '#dddddb', landing: '#d6d7d5', step: '#e6e6e3', trim: '#b9baba' };
const POST_COUNT = 3;

export function createSpotModel(voidColor) {
  const spot = new Group();
  const concrete = createConcreteMaterials(voidColor);
  const width = SPOT.halfWidth * 2;

  addBlock(spot, concrete.runway, {
    from: [SPOT.runwayStart, -FOUNDATION_DEPTH, -SPOT.halfWidth],
    to: [0, SPOT.topHeight, SPOT.halfWidth],
  });
  addBlock(spot, concrete.landing, {
    from: [SPOT.stairsEnd, -FOUNDATION_DEPTH, -SPOT.halfWidth],
    to: [SPOT.landingEnd, 0, SPOT.halfWidth],
  });
  for (let i = 0; i < SPOT.stepCount - 1; i++) {
    const x = i * SPOT.stepTread;
    const top = SPOT.topHeight - (i + 1) * SPOT.stepRise;
    addBlock(spot, concrete.step, {
      from: [x, -FOUNDATION_DEPTH, -SPOT.halfWidth],
      to: [x + SPOT.stepTread, top, SPOT.halfWidth],
    });
    addNosing(spot, concrete.trim, x, top + SPOT.stepRise, width);
  }
  addNosing(spot, concrete.trim, SPOT.stairsEnd, SPOT.stepRise, width);

  spot.add(createRail(), createPlanter(concrete.trim), createBench(concrete.trim));
  spot.add(createCone(-9, SPOT.topHeight, 3.4), createCone(9, 0, -3.4), createCone(10, 0, -3.5));
  return spot;
}

function addBlock(parent, material, { from, to }) {
  const size = to.map((value, axis) => value - from[axis]);
  const block = new Mesh(new BoxGeometry(...size), material);
  block.position.set(...from.map((value, axis) => value + size[axis] / 2));
  block.castShadow = true;
  block.receiveShadow = true;
  parent.add(block);
  return block;
}

/** The darker edge of a step, so that the stairs read clearly from above. */
function addNosing(parent, material, x, top, width) {
  const nosing = new Mesh(new BoxGeometry(0.05, 0.02, width), material);
  nosing.position.set(x - 0.022, top - 0.006, 0);
  nosing.receiveShadow = true;
  parent.add(nosing);
}

function createConcreteMaterials(voidColor) {
  const texture = createConcreteTexture();
  const create = (color) => {
    const material = new MeshStandardMaterial({ color, map: texture, roughness: 0.95 });
    projectTextureFromWorld(material);
    fadeIntoVoid(material, voidColor);
    return material;
  };
  return Object.fromEntries(
    Object.entries(CONCRETE_COLORS).map(([name, color]) => [name, create(color)]),
  );
}

/** Soft stains and grain drawn on a canvas; a seeded generator keeps every visit the same. */
function createConcreteTexture() {
  const SIZE = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  context.fillStyle = '#f4f4f4';
  context.fillRect(0, 0, SIZE, SIZE);

  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 40; i++) {
    const [x, y, radius] = [random() * SIZE, random() * SIZE, 30 + random() * 90];
    const stain = context.createRadialGradient(x, y, 0, x, y, radius);
    const shade = random() > 0.5 ? '255, 255, 255' : '150, 145, 135';
    stain.addColorStop(0, `rgba(${shade}, 0.14)`);
    stain.addColorStop(1, `rgba(${shade}, 0)`);
    context.fillStyle = stain;
    context.fillRect(0, 0, SIZE, SIZE);
  }
  for (let i = 0; i < 5000; i++) {
    context.fillStyle = `rgba(90, 85, 80, ${random() * 0.12})`;
    context.fillRect(random() * SIZE, random() * SIZE, 1.5, 1.5);
  }
  // Joints between the cast slabs.
  context.strokeStyle = 'rgba(95, 90, 82, 0.4)';
  context.lineWidth = 2.5;
  context.strokeRect(0, 0, SIZE, SIZE);

  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Lays the texture by world position, so blocks of any size get slabs of the same size. */
function projectTextureFromWorld(material) {
  const SLAB_METRES = 4;
  addShaderPatch(material, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vSpotPosition;\nvarying vec3 vSpotNormal;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSpotPosition = (modelMatrix * vec4(position, 1.0)).xyz;
        vSpotNormal = normal;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vSpotPosition;\nvarying vec3 vSpotNormal;',
      )
      .replace(
        '#include <map_fragment>',
        `vec2 spotUv = abs(vSpotNormal.y) > 0.5
          ? vSpotPosition.xz
          : (abs(vSpotNormal.x) > 0.5 ? vSpotPosition.zy : vSpotPosition.xy);
        diffuseColor *= texture2D(map, spotUv / ${SLAB_METRES.toFixed(1)});`,
      );
  });
}

/** The foundations dissolve into the background instead of ending in a hard edge. */
function fadeIntoVoid(material, voidColor) {
  addShaderPatch(material, (shader) => {
    shader.uniforms.voidColor = { value: new Color(voidColor) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 voidColor;')
      .replace(
        '#include <tonemapping_fragment>',
        `#include <tonemapping_fragment>
        float voidAmount = smoothstep(0.2, 4.2, -vSpotPosition.y);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, voidColor, voidAmount);`,
      );
  });
}

function addShaderPatch(material, patch) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous.call(material, shader, renderer);
    patch(shader);
  };
}

function createRail() {
  const rail = new Group();
  const steel = new MeshStandardMaterial({ color: '#d2502f', roughness: 0.45, metalness: 0.25 });
  const start = new Vector3(RAIL.start.x, RAIL.start.y, RAIL.z);
  const end = new Vector3(RAIL.end.x, RAIL.end.y, RAIL.z);
  addTube(rail, steel, start, end);
  for (let i = 0; i < POST_COUNT; i++) {
    const x = RAIL.start.x + 0.25 + (i / (POST_COUNT - 1)) * (RAIL.end.x - RAIL.start.x - 0.5);
    const isOverStep = x > 0 && x < SPOT.stairsEnd;
    const stepTop = SPOT.topHeight - (Math.floor(x / SPOT.stepTread) + 1) * SPOT.stepRise;
    const flatTop = x <= 0 ? SPOT.topHeight : 0;
    const foot = isOverStep ? stepTop : flatTop;
    addTube(rail, steel, new Vector3(x, foot, RAIL.z), new Vector3(x, railHeight(x), RAIL.z));
  }
  return rail;
}

function addTube(parent, material, from, to) {
  const direction = to.clone().sub(from);
  const geometry = new CylinderGeometry(RAIL.radius, RAIL.radius, direction.length(), 14);
  const tube = new Mesh(geometry, material);
  tube.position.copy(from).add(to).multiplyScalar(0.5);
  tube.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
  tube.castShadow = true;
  parent.add(tube);
}

// The props float on islets of their own, outside the area where one can skate.

function createPlanter(material) {
  const planter = new Group();
  const z = -SPOT.halfWidth - 2;
  addBlock(planter, material, { from: [-7, -FOUNDATION_DEPTH, z - 1], to: [-4.6, 2, z + 1] });

  const bark = new MeshStandardMaterial({ color: '#8d7460', roughness: 1 });
  const leaves = new MeshStandardMaterial({ color: '#a3b58c', roughness: 1, flatShading: true });
  const trunk = new Mesh(new CylinderGeometry(0.09, 0.15, 2, 7), bark);
  trunk.position.set(-5.8, 3, z);
  trunk.castShadow = true;
  planter.add(trunk);
  const crowns = [
    [-5.8, 4.4, z, 1],
    [-5.2, 3.9, z + 0.4, 0.65],
    [-6.5, 4, z - 0.2, 0.7],
  ];
  for (const [x, y, crownZ, radius] of crowns) {
    const crown = new Mesh(new IcosahedronGeometry(radius, 1), leaves);
    crown.position.set(x, y, crownZ);
    crown.castShadow = true;
    planter.add(crown);
  }
  return planter;
}

function createBench(material) {
  const bench = new Group();
  const z = -SPOT.halfWidth - 1.6;
  addBlock(bench, material, { from: [6, -FOUNDATION_DEPTH, z - 0.9], to: [10, 0, z + 0.9] });
  const wood = new MeshStandardMaterial({ color: '#c69c6d', roughness: 0.8 });
  for (const offset of [-0.17, 0, 0.17]) {
    addBlock(bench, wood, {
      from: [6.8, 0.42, z + offset - 0.07],
      to: [9.2, 0.47, z + offset + 0.07],
    });
  }
  for (const x of [7.1, 8.8]) {
    addBlock(bench, material, { from: [x, 0, z - 0.22], to: [x + 0.12, 0.42, z + 0.22] });
  }
  return bench;
}

function createCone(x, y, z) {
  const cone = new Group();
  const orange = new MeshStandardMaterial({ color: '#e8833a', roughness: 0.7 });
  const body = new Mesh(new ConeGeometry(0.13, 0.45, 16), orange);
  body.position.y = 0.245;
  const base = new Mesh(new BoxGeometry(0.34, 0.03, 0.34), orange);
  base.position.y = 0.015;
  for (const mesh of [body, base]) {
    mesh.castShadow = true;
    cone.add(mesh);
  }
  cone.position.set(x, y, z);
  return cone;
}
