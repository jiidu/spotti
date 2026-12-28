// Shapes that the parts of the skater are built from.

import { Mesh } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const ROUNDING_SEGMENTS = 3;

export function roundedBox(
  width,
  height,
  depth,
  material,
  radius = Math.min(width, height, depth) * 0.35,
) {
  const geometry = new RoundedBoxGeometry(width, height, depth, ROUNDING_SEGMENTS, radius);
  return new Mesh(geometry, material);
}
