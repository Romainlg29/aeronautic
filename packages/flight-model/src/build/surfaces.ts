import type { VaporAirframe } from "@aeronautic/wing-vapor";
import { type WingShape, shapeStation } from "@aeronautic/wing-vapor/physics";
import { stallAngles, liftTables } from "../aerodynamics";
import type { ControlPanel, FinShape } from "../measure";
import { type LiftingSurface, type Vec3, STRIP_STRIDE, STRIP } from "../types";
import { addControls } from "./controlEffects";

// Strips a side on the wing, and on anything smaller
/** @internal */
export const WING_STRIPS = 10;

/** @internal */
export const SMALL_STRIPS = 4;

/**
 * A surface's coefficients, before its strips.
 * @param kind What it is
 * @param shape Its planform
 * @param areaSquareMeters Its area, both sides
 * @param strips Its strips
 * @returns The surface
 * @internal
 */
export const liftingSurface = (
  kind: LiftingSurface["kind"],
  shape: VaporAirframe,
  areaSquareMeters: number,
  strips: Float64Array,
): LiftingSurface => {
  const { stall, burst, apex, parted } = stallAngles(shape);

  return {
    kind,
    areaSquareMeters,
    sweepTan: Math.tan(shape.leadingEdgeSweepRadians),
    stallRadians: stall,
    burstRadians: burst,
    burstApexRadians: apex,
    edgeParted: parted,
    downwash: 0,
    ...liftTables(shape),
    strips,
  };
};

/**
 * Where a surface sits on the aircraft, and what moves on it.
 * @internal
 */
export type SurfaceMount = {
  /** The centre of mass, in the body's axes */
  centre: Vec3;

  /** Its moving parts */
  controls: readonly ControlPanel[];
};

/** Make every strip's area its share of the whole. */
const shareArea = (strips: Float64Array) => {
  let carried = 0;

  for (let at = 0; at < strips.length; at += STRIP_STRIDE) {
    carried += strips[at + STRIP.area];
  }

  for (let at = 0; at < strips.length; at += STRIP_STRIDE) {
    strips[at + STRIP.area] /= carried;
  }
};

/**
 * A pair of wings' strips, from a wing's table.
 * @param shape The table
 * @param count Strips a side
 * @param mount Where it sits, and its moving parts
 * @param dihedralRadians Its dihedral
 * @returns The strips, right side then left
 * @internal
 */
export const wingStrips = (
  shape: WingShape,
  count: number,
  { centre, controls }: SurfaceMount,
  dihedralRadians: number,
): Float64Array => {
  const strips = new Float64Array(count * 2 * STRIP_STRIDE);

  // Closer together at the tip, where the loading falls away
  const edge = (index: number) =>
    shape.semispanMeters * Math.sin((Math.PI / 2) * (index / count));

  for (let index = 0; index < count * 2; index++) {
    const side = index < count ? 1 : -1;
    const from = edge(index % count);
    const to = edge((index % count) + 1);
    const out = (from + to) / 2;
    const station = shapeStation(shape, out);
    const at = index * STRIP_STRIDE;

    strips[at + STRIP.x] = side * out - centre[0];
    strips[at + STRIP.y] = station.midMeters - centre[1];
    strips[at + STRIP.z] = station.leadingMeters - centre[2];
    strips[at + STRIP.chord] = station.chordMeters;

    // The loading is c_l c: as a coefficient times a chord, an area
    strips[at + STRIP.area] = station.loading * (to - from);
    strips[at + STRIP.nx] = -side * Math.sin(dihedralRadians);
    strips[at + STRIP.ny] = Math.cos(dihedralRadians);
    strips[at + STRIP.outboard] = side;
    strips[at + STRIP.controlAt] = 0.5;
    addControls(
      { strips, at, chordMeters: station.chordMeters, from, to, side },
      controls,
    );
  }

  shareArea(strips);

  return strips;
};

/**
 * The fins' strips.
 * @param fins The fin or the pair
 * @param mount Where they sit, and their rudders
 * @returns The strips, right fin then left
 * @internal
 */
export const finStrips = (
  fins: FinShape,
  { centre, controls }: SurfaceMount,
): Float64Array => {
  const strips = new Float64Array(fins.count * SMALL_STRIPS * STRIP_STRIDE);
  const step = fins.heightMeters / SMALL_STRIPS;

  for (let index = 0; index < fins.count * SMALL_STRIPS; index++) {
    const along = ((index % SMALL_STRIPS) + 0.5) / SMALL_STRIPS;
    const pairSide = index < SMALL_STRIPS ? 1 : -1;
    const side = fins.count === 1 ? 0 : pairSide;
    const height = fins.heightMeters * along;
    const middle = fins.rootMeters + height;
    const chordMeters =
      fins.rootChordMeters +
      (fins.tipChordMeters - fins.rootChordMeters) * along;
    const at = index * STRIP_STRIDE;

    strips[at + STRIP.x] =
      side * (fins.offsetMeters + height * Math.tan(fins.cantRadians)) -
      centre[0];
    strips[at + STRIP.y] = middle - centre[1];
    strips[at + STRIP.z] =
      fins.leadingMeters + height * Math.tan(fins.sweepRadians) - centre[2];
    strips[at + STRIP.chord] = chordMeters;
    strips[at + STRIP.area] = chordMeters;
    strips[at + STRIP.nx] = Math.cos(fins.cantRadians);
    strips[at + STRIP.ny] = -side * Math.sin(fins.cantRadians);
    strips[at + STRIP.controlAt] = 0.5;
    addControls(
      {
        strips,
        at,
        chordMeters,
        from: middle - step / 2,
        to: middle + step / 2,
        side,
      },
      controls,
    );
  }

  shareArea(strips);

  return strips;
};
