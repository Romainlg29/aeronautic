import type { MeasuredAirframe } from "../measure";
import { type SecondarySurface, SHAPE_STATIONS } from "../wingShape";

// Bumped whenever the table's layout changes, so an old bake is refused
// rather than misread
const BAKE_VERSION = 2;

/**
 * A measured airframe as plain JSON, to bake at build time and ship in place
 * of the capture.
 */
export type BakedAirframe = {
  version: number;
  airframe: MeasuredAirframe["airframe"];
  shape: {
    semispanMeters: number;
    rootSpanMeters: number;
    leadingMeters: number[];
    chordMeters: number[];
    midMeters: number[];
    thickness: number[];
    loading: number[];
    secondary: SecondarySurface | null;
  };
};

// Millimetres, and four figures for the ratios, are far finer than the views
// resolve, and keep the JSON short
const round = (values: Float32Array, digits: number): number[] =>
  Array.from(values, (value) => Number(value.toFixed(digits)));

/**
 * Bake a measured airframe into JSON.
 * @param measured What `captureAirframe` returned
 * @returns Plain data, for `JSON.stringify`
 * @example
 * ```tsx
 * import { serializeCapture, captureAirframe } from "@aeronautic/wing-vapor";
 * import type { Object3D } from "three";
 *
 * declare const model: Object3D;
 *
 * const json = JSON.stringify(serializeCapture(captureAirframe(model)));
 *
 * console.log(json.length, "characters");
 * ```
 */
export const serializeCapture = (measured: MeasuredAirframe): BakedAirframe => {
  const { shape } = measured;

  return {
    version: BAKE_VERSION,
    airframe: { ...measured.airframe },
    shape: {
      semispanMeters: shape.semispanMeters,
      rootSpanMeters: shape.rootSpanMeters,
      leadingMeters: round(shape.leadingMeters, 3),
      chordMeters: round(shape.chordMeters, 3),
      midMeters: round(shape.midMeters, 3),
      thickness: round(shape.thickness, 4),
      loading: round(shape.loading, 4),
      secondary: shape.secondary ? { ...shape.secondary } : null,
    },
  };
};

/**
 * Read a baked airframe back.
 * @param baked What `serializeCapture` made, parsed
 * @returns The measured airframe, as the capture would have returned it
 * @example
 * ```tsx
 * import { type BakedAirframe, deserializeCapture, WingVapor } from "@aeronautic/wing-vapor";
 *
 * declare const baked: BakedAirframe;
 *
 * const { airframe, shape } = deserializeCapture(baked);
 *
 * new WingVapor({ airframe, shape });
 * ```
 */
export const deserializeCapture = (baked: BakedAirframe): MeasuredAirframe => {
  if (baked.version !== BAKE_VERSION) {
    throw new Error(
      `@aeronautic/wing-vapor: a bake of version ${baked.version}, this reads ${BAKE_VERSION}; capture again`,
    );
  }

  const table = (values: number[]) => {
    if (values.length !== SHAPE_STATIONS) {
      throw new Error(
        `@aeronautic/wing-vapor: a baked table of ${values.length} stations, not ${SHAPE_STATIONS}`,
      );
    }

    return Float32Array.from(values);
  };

  const { shape } = baked;

  return {
    airframe: { ...baked.airframe },
    shape: {
      semispanMeters: shape.semispanMeters,
      rootSpanMeters: shape.rootSpanMeters,
      leadingMeters: table(shape.leadingMeters),
      chordMeters: table(shape.chordMeters),
      midMeters: table(shape.midMeters),
      thickness: table(shape.thickness),
      loading: table(shape.loading),
      secondary: shape.secondary ? { ...shape.secondary } : null,
    },
  };
};
