import {
  Data3DTexture,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
} from "three";
import { randomShare } from "../random";

// The billows' noise, baked once into a small tiling volume
// See docs/design/damage.md

/** How many texels the volume has along each side. */
const TEXELS = 48;

/** Its octaves: how many cells a tile holds, and what each weighs. */
const OCTAVES = [
  { cells: 3, weight: 0.6 },
  { cells: 6, weight: 0.28 },
  { cells: 12, weight: 0.12 },
] as const;

/** One point in each cell of a tile, xyz, in cells. */
const scatterPoints = (cells: number): Float32Array => {
  const points = new Float32Array(cells ** 3 * 3);

  for (let index = 0; index < points.length; index++) {
    points[index] = randomShare(cells, index);
  }

  return points;
};

/**
 * How far the nearest cell's point is, squared and in cells, 1 at most, with
 * the tile repeating.
 */
const nearestSquared = (
  at: readonly [number, number, number],
  points: Float32Array,
  cells: number,
): number => {
  const [x, y, z] = at;
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  const cellZ = Math.floor(z);
  let nearest = 1;

  for (let neighbor = 0; neighbor < 27; neighbor++) {
    const i = cellX + (neighbor % 3) - 1;
    const j = cellY + (Math.floor(neighbor / 3) % 3) - 1;
    const k = cellZ + Math.floor(neighbor / 9) - 1;
    const index =
      ((((k + cells) % cells) * cells + ((j + cells) % cells)) * cells +
        ((i + cells) % cells)) *
      3;
    const offsetX = i + points[index] - x;
    const offsetY = j + points[index + 1] - y;
    const offsetZ = k + points[index + 2] - z;

    nearest = Math.min(
      nearest,
      offsetX * offsetX + offsetY * offsetY + offsetZ * offsetZ,
    );
  }

  return nearest;
};

/**
 * The volume's texels: round billows with creases between them, 1 at the top
 * of a billow and 0 in the deepest crease.
 * @returns One byte a texel, x fastest
 * @internal
 */
export const buildPuffNoise = (): Uint8Array => {
  const values = new Float32Array(TEXELS ** 3);

  for (const { cells, weight } of OCTAVES) {
    const points = scatterPoints(cells);
    const scale = cells / TEXELS;

    for (let index = 0; index < values.length; index++) {
      const x = index % TEXELS;
      const y = Math.floor(index / TEXELS) % TEXELS;
      const z = Math.floor(index / (TEXELS * TEXELS));
      const squared = nearestSquared(
        [(x + 0.5) * scale, (y + 0.5) * scale, (z + 0.5) * scale],
        points,
        cells,
      );

      values[index] += weight * (1 - squared);
    }
  }

  let least = Infinity;
  let most = -Infinity;

  for (const value of values) {
    least = Math.min(least, value);
    most = Math.max(most, value);
  }

  return Uint8Array.from(values, (value) =>
    Math.round(((value - least) / (most - least)) * 255),
  );
};

let volume: Data3DTexture | null = null;

/**
 * The volume the puffs are broken up with, built once and shared.
 * @returns The texture
 * @internal
 */
export const getPuffNoise = (): Data3DTexture => {
  if (volume) return volume;

  volume = new Data3DTexture(
    buildPuffNoise() as Uint8Array<ArrayBuffer>,
    TEXELS,
    TEXELS,
    TEXELS,
  );
  volume.name = "damage_puff_noise";
  volume.format = RedFormat;
  volume.type = UnsignedByteType;
  volume.magFilter = LinearFilter;
  volume.minFilter = LinearFilter;
  volume.wrapS = RepeatWrapping;
  volume.wrapT = RepeatWrapping;
  volume.wrapR = RepeatWrapping;
  volume.unpackAlignment = 1;
  volume.needsUpdate = true;

  return volume;
};
