import {
  DataArrayTexture,
  RGBAFormat,
  FloatType,
  NearestFilter,
  BufferGeometry,
  Float32BufferAttribute,
} from "three";

// Puffs written a row of the puffs' texture, and so a layer of it
/** @internal */
export const PUFF_ROW = 1024;

// A layer holds that many puffs, a row for each of what a puff carries: its
// name, seconds, extinction; its width, speed and way back; then on each
// engine's trail where it is, and the share of the light it takes
/** @internal */
export const PUFF_BLOCKS = 2;

/**
 * Where one trail's puffs have the light of what glows near them, a row past
 * where they are: their texture is made for two trails
 * @internal
 */
export const GLOW_BLOCK = PUFF_BLOCKS + 1;

/**
 * How many layers of the puffs' texture so many puffs take.
 * @param puffs The puffs a trail
 * @returns The layers
 * @internal
 */
export const puffLayers = (puffs: number) =>
  Math.max(Math.ceil(puffs / PUFF_ROW), 1);

/**
 * Make the texture the puffs ride in, as the trails' laying writes it, read
 * texel by texel: a layer for every so many puffs, so only the layers with
 * puffs in them are sent to the GPU. Full floats: a trail runs kilometres.
 * @param puffs The most puffs a trail
 * @param engines How many trails
 * @returns The texture
 * @internal
 */
export const createPuffTexture = (
  puffs: number,
  engines: number,
): DataArrayTexture => {
  const rows = PUFF_BLOCKS + Math.max(engines, 1);
  const layers = puffLayers(puffs);
  const texture = new DataArrayTexture(
    new Float32Array(PUFF_ROW * rows * layers * 4),
    PUFF_ROW,
    rows,
    layers,
  );

  texture.format = RGBAFormat;
  texture.type = FloatType;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.name = "ContrailPuffs";

  return texture;
};

/**
 * Where a puff's texel of one block is in the puffs' texture's data.
 * @param puff Which puff
 * @param block Which block: 0 or 1, then 2 on for each engine
 * @param engines How many trails
 * @returns The index of its first float
 * @internal
 */
export const puffTexel = (puff: number, block: number, engines: number) => {
  const layer = Math.floor(puff / PUFF_ROW);
  const rows = PUFF_BLOCKS + Math.max(engines, 1);

  return ((layer * rows + block) * PUFF_ROW + puff - layer * PUFF_ROW) * 4;
};

/**
 * The puffs: a square for each puff of each engine's trail, the puffs
 * outermost, so drawing the first n of them draws n a trail. Each corner
 * carries only which corner, which puff and which engine: where it goes is
 * read from the textures.
 * @param puffs The most puffs a trail
 * @param engines How many trails
 * @returns The geometry
 * @internal
 */
export const createPuffGeometry = (
  puffs: number,
  engines: number,
): BufferGeometry => {
  const corners: number[] = [];
  const owners: number[] = [];
  const indices: number[] = [];

  for (let puff = 0; puff < puffs; puff++) {
    for (let engine = 0; engine < engines; engine++) {
      const base = corners.length / 3;

      corners.push(-1, -1, puff, 1, -1, puff, 1, 1, puff, -1, 1, puff);
      owners.push(engine, engine, engine, engine);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute("position", new Float32BufferAttribute(corners, 3));
  geometry.setAttribute("puffEngine", new Float32BufferAttribute(owners, 1));
  geometry.setIndex(indices);

  return geometry;
};
