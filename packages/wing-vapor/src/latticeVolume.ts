import {
  Data3DTexture,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  UnsignedByteType,
} from "three";

/**
 * How many cells each side of the volume has before it repeats.
 * @internal
 */
export const LATTICE_CELLS = 32;

/**
 * One number a cell, thrown alike on every run.
 * @returns A byte a cell, x fastest
 * @internal
 */
export const buildLattice = (): Uint8Array<ArrayBuffer> => {
  const cells = new Uint8Array(LATTICE_CELLS ** 3);
  let seed = 1;

  for (let index = 0; index < cells.length; index++) {
    // Park and Miller's generator
    seed = (seed * 48_271) % 2_147_483_647;
    cells[index] = Math.floor((seed / 2_147_483_647) * 256);
  }

  return cells;
};

let volume: Data3DTexture | null = null;

/**
 * The volume the moisture's patches and the spray are torn with, built once
 * and shared: 32 KiB.
 * @returns The texture
 * @internal
 */
export const getLatticeVolume = (): Data3DTexture => {
  if (volume) return volume;

  volume = new Data3DTexture(
    buildLattice(),
    LATTICE_CELLS,
    LATTICE_CELLS,
    LATTICE_CELLS,
  );
  volume.name = "WingVaporLattice";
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
