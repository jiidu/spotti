// The renderer, the light and the pale void around the spot.

import {
  BoxGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { createSpotModel } from './spotModel.js';

export const VOID_COLOR = '#dfe3e2';
const MAX_PIXEL_RATIO = 2;
const FOG = { near: 22, far: 75 };
const SUN_OFFSET = { x: -5, y: 13, z: 8 };
const SHADOW_REACH = 11;

export class World {
  constructor(canvas) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;

    this.scene = new Scene();
    this.scene.background = new Color(VOID_COLOR);
    this.scene.fog = new Fog(VOID_COLOR, FOG.near, FOG.far);
    this.camera = new PerspectiveCamera(50, 1, 0.05, 200);

    this.scene.add(new HemisphereLight('#ffffff', '#cdccc9', 2.1));
    this.addSun();
    this.scene.add(createSpotModel(VOID_COLOR), createDistantBlocks());

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  addSun() {
    this.sun = new DirectionalLight('#fff7ea', 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 4;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    const { camera } = this.sun.shadow;
    camera.left = camera.bottom = -SHADOW_REACH;
    camera.right = camera.top = SHADOW_REACH;
    camera.far = 40;
    this.scene.add(this.sun, this.sun.target);
  }

  resize() {
    const { innerWidth: width, innerHeight: height } = window;
    this.renderer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Draws the scene. Shadows are sharpest around `focus`, so the light follows it. */
  render(focus) {
    this.sun.target.position.set(focus.x, 0, 0);
    this.sun.position.set(focus.x + SUN_OFFSET.x, SUN_OFFSET.y, SUN_OFFSET.z);
    this.renderer.render(this.scene, this.camera);
  }
}

/** Faint blocks far away give the void some depth when the camera moves. */
function createDistantBlocks() {
  const group = new Group();
  const material = new MeshBasicMaterial({ color: '#c3c9c9' });
  const BLOCK_COUNT = 18;
  for (let i = 0; i < BLOCK_COUNT; i++) {
    const angle = (i / BLOCK_COUNT) * Math.PI * 2;
    // Uneven but always the same, without a random generator.
    const variation = (i * 0.618) % 1;
    const distance = 38 + variation * 20;
    const block = new Mesh(new BoxGeometry(4 + variation * 5, 3 + variation * 9, 5), material);
    const height = -9 + ((i * 0.37) % 1) * 15;
    block.position.set(6 + Math.cos(angle) * distance, height, Math.sin(angle) * distance);
    block.rotation.y = angle * 2;
    group.add(block);
  }
  return group;
}
