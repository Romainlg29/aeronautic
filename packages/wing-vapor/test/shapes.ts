import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Mesh,
} from "three";

/**
 * A closed biconvex wing of any planform, in the canonical frame.
 * @param semispan Centreline to tip
 * @param leading Where the leading edge is at one span
 * @param trailing And the trailing edge
 * @param thickness Thickness over chord
 * @returns The geometry
 */
export const planformWing = (
  semispan: number,
  leading: (span: number) => number,
  trailing: (span: number) => number,
  thickness = 0.05,
): BufferGeometry => {
  const spans = 48;
  const chords = 16;
  const positions: number[] = [];

  const point = (eta: number, xi: number, side: number) => {
    const z = eta * semispan;
    const front = leading(Math.abs(z));
    const chord = trailing(Math.abs(z)) - front;

    return [
      front + xi * chord,
      side * 2 * thickness * chord * xi * (1 - xi),
      z,
    ];
  };

  for (const side of [1, -1]) {
    for (let i = 0; i < spans; i++) {
      for (let j = 0; j < chords; j++) {
        const e0 = -1 + (2 * i) / spans;
        const e1 = -1 + (2 * (i + 1)) / spans;
        const x0 = j / chords;
        const x1 = (j + 1) / chords;

        positions.push(
          ...point(e0, x0, side),
          ...point(e1, x0, side),
          ...point(e1, x1, side),
          ...point(e0, x0, side),
          ...point(e1, x1, side),
          ...point(e0, x1, side),
        );
      }
    }
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));

  return geometry;
};

/**
 * A round body along x.
 * @param nose Where its nose is
 * @param length How long
 * @param radius How fat
 * @returns The mesh
 */
export const roundBody = (
  nose: number,
  length: number,
  radius: number,
): Mesh => {
  const body = new Mesh(new CylinderGeometry(radius, radius, length, 32));

  body.rotation.z = Math.PI / 2;
  body.position.set(nose + length / 2, 0, 0);

  return body;
};
