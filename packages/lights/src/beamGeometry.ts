import { BufferGeometry, Float32BufferAttribute } from "three";

/**
 * A cone round +Z, its apex at the origin and its base the unit circle at
 * z = 1, closed, its faces outward. Scaled by the beam's half-angles and
 * length, it is the beam's hull.
 * @param segments Round its rim
 * @returns The geometry
 * @internal
 */
export const createBeamGeometry = (segments = 32): BufferGeometry => {
  const positions = [0, 0, 0, 0, 0, 1];
  const indices: number[] = [];

  for (let index = 0; index < segments; index++) {
    const angle = (index / segments) * Math.PI * 2;

    positions.push(Math.cos(angle), Math.sin(angle), 1);
  }

  for (let index = 0; index < segments; index++) {
    const here = 2 + index;
    const next = 2 + ((index + 1) % segments);

    indices.push(0, next, here, 1, here, next);
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);

  return geometry;
};
