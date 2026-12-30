import {
  DataTexture,
  RGBAFormat,
  HalfFloatType,
  LinearFilter,
  ClampToEdgeWrapping,
  DataUtils,
  FloatType,
  NearestFilter,
} from "three";
import { CONDENSATION_TEXELS } from "./condensation";
import { SHAPE_ROWS } from "./nodes/fieldShared";
import { TRAIL_POINTS, type TrailPaths } from "./trails";
import type { EdgePath } from "./vaporTypes";
import { SHAPE_STATIONS, type WingShape } from "@aeronautic/core";

/**
 * Make the condensation table's texture, to be filled with `writeVaporTable`.
 * Half floats, so it filters on every backend.
 * @returns The texture
 * @example
 * ```tsx
 * import { createVaporTable } from "@aeronautic/wing-vapor/nodes";
 *
 * const table = createVaporTable();
 *
 * table.dispose();
 * ```
 */
export const createVaporTable = (): DataTexture => {
  const table = new DataTexture(
    new Uint16Array(CONDENSATION_TEXELS * 4),
    CONDENSATION_TEXELS,
    1,
    RGBAFormat,
    HalfFloatType,
  );

  table.magFilter = LinearFilter;
  table.minFilter = LinearFilter;
  table.wrapS = ClampToEdgeWrapping;
  table.wrapT = ClampToEdgeWrapping;
  table.generateMipmaps = false;
  table.name = "WingVaporCondensation";

  return table;
};

/**
 * Fill the condensation table's texture.
 * @param table The texture
 * @param values `condensationTable`'s floats
 * @example
 * ```tsx
 * import { writeVaporTable, createVaporTable } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const values: Float32Array;
 *
 * writeVaporTable(createVaporTable(), values);
 * ```
 */
export const writeVaporTable = (table: DataTexture, values: Float32Array) => {
  const data = table.image.data as Uint16Array;

  for (let index = 0; index < values.length; index++) {
    data[index] = DataUtils.toHalfFloat(values[index]);
  }

  table.needsUpdate = true;
};

/**
 * Make the texture the wing's tables ride in, to be filled with
 * `writeShapeTexture`. Half floats, so it filters on every backend: a
 * millimetre's resolution on a ten metre chord.
 * @returns The texture
 * @example
 * ```tsx
 * import { createShapeTexture } from "@aeronautic/wing-vapor/nodes";
 *
 * const texture = createShapeTexture();
 *
 * texture.dispose();
 * ```
 */
export const createShapeTexture = (): DataTexture => {
  const shape = new DataTexture(
    new Uint16Array(SHAPE_STATIONS * SHAPE_ROWS * 4),
    SHAPE_STATIONS,
    SHAPE_ROWS,
    RGBAFormat,
    HalfFloatType,
  );

  shape.magFilter = LinearFilter;
  shape.minFilter = LinearFilter;
  shape.wrapS = ClampToEdgeWrapping;
  shape.wrapT = ClampToEdgeWrapping;
  shape.generateMipmaps = false;
  shape.name = "WingVaporShape";

  return shape;
};

/** Four channels a texel */
const LOADING_AT = SHAPE_STATIONS * 4;
const PATH_AT = LOADING_AT * 2;

/**
 * Write what a flight changes of a wing's tables: its loading, and how strong
 * the leading-edge vortex is along its path.
 * @param texture The texture, with the wing's tables in it
 * @param shape The wing
 * @param path The leading-edge vortex's path along it
 * @hot
 * @internal
 */
export const writeLoading = (
  texture: DataTexture,
  { loading, asymmetry }: WingShape,
  { growth }: EdgePath,
) => {
  const data = texture.image.data as Uint16Array;

  for (let station = 0; station < SHAPE_STATIONS; station++) {
    const at = station * 4;

    data[LOADING_AT + at] = DataUtils.toHalfFloat(loading[station]);
    data[LOADING_AT + at + 1] = DataUtils.toHalfFloat(
      asymmetry ? asymmetry[station] : 0,
    );
    data[PATH_AT + at + 3] = DataUtils.toHalfFloat(growth[station]);
  }

  texture.needsUpdate = true;
};

/**
 * Write a wing's tables into its texture: a row of stations (leading edge,
 * chord, mid-plane, thickness), a row of loading and of what one wing has more
 * of it, and a row of the leading-edge vortex's path (its span, the surface
 * under it, its reach, how strong it is).
 * @param texture The texture
 * @param shape The wing
 * @param path The leading-edge vortex's path along it
 * @example
 * ```tsx
 * import type { WingShape } from "@aeronautic/core";
 * import { type EdgePath, writeShapeTexture, createShapeTexture } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const shape: WingShape;
 * declare const path: EdgePath;
 *
 * writeShapeTexture(createShapeTexture(), shape, path);
 * ```
 */
export const writeShapeTexture = (
  texture: DataTexture,
  shape: WingShape,
  path: EdgePath,
) => {
  const data = texture.image.data as Uint16Array;

  const put = (row: number, station: number, values: number[]) => {
    const offset = (row * SHAPE_STATIONS + station) * 4;

    for (let channel = 0; channel < 4; channel++) {
      data[offset + channel] = DataUtils.toHalfFloat(values[channel] ?? 0);
    }
  };

  for (let station = 0; station < SHAPE_STATIONS; station++) {
    put(0, station, [
      shape.leadingMeters[station],
      shape.chordMeters[station],
      shape.midMeters[station],
      shape.thickness[station],
    ]);
    put(2, station, [
      path.spanMeters[station],
      path.surfaceMeters[station],
      path.reachMeters[station],
    ]);
  }

  writeLoading(texture, shape, path);
};

/**
 * Make the texture the tip vortices' trails ride in, a row each, the wing's
 * then a canard's or a tailplane's, to be filled
 * every frame with `writeTrailTexture`. Full floats, read texel by texel:
 * a trail runs hundreds of metres, and half floats would put its points a
 * quarter of a metre apart from where they are.
 * @returns The texture
 * @internal
 */
export const createTrailTexture = (): DataTexture => {
  const trails = new DataTexture(
    new Float32Array(TRAIL_POINTS * 4 * 4),
    TRAIL_POINTS,
    4,
    RGBAFormat,
    FloatType,
  );

  trails.magFilter = NearestFilter;
  trails.minFilter = NearestFilter;
  trails.generateMipmaps = false;
  trails.name = "WingVaporTrails";

  return trails;
};

/**
 * Write every trail into their texture: the wing's two, then a canard's or a
 * tailplane's.
 * @param texture The texture
 * @param trails The wing's trails
 * @param second The second surface's
 * @internal
 */
export const writeTrailTexture = (
  texture: DataTexture,
  trails: TrailPaths,
  second: TrailPaths,
) => {
  const data = texture.image.data as Float32Array;

  [trails.positive, trails.negative, second.positive, second.negative].forEach(
    (points, row) => {
      for (let index = 0; index < TRAIL_POINTS; index++) {
        const offset = (row * TRAIL_POINTS + index) * 4;

        data[offset] = points[index * 3];
        data[offset + 1] = points[index * 3 + 1];
        data[offset + 2] = points[index * 3 + 2];
      }
    },
  );

  texture.needsUpdate = true;
};
