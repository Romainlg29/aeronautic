import { readNumbers, readSteps } from "./readNumbers";
import { refuseDamaged } from "./refuse";

// The section `LIFT`, as `LiftSpread` in crates/flight-data writes it

/**
 * What pushes the right wing up, strip by strip and then the rest of that side,
 * a canard or a tailplane: for each Mach number, one after the other. Each is
 * over the dynamic pressure, m².
 */
export type FlightLiftStrips = {
  /** The flow that holds to the wing, for each radian of angle of attack */
  alpha: Float32Array;

  /** The leading-edge flaps, the stick aft and the flaps, all the way */
  leadingEdge: Float32Array;
  pull: Float32Array;
  flaps: Float32Array;

  /** The stick all the way right. It and the next three oppose the left wing's */
  roll: Float32Array;

  /** For each radian that it turns right wing up a metre flown */
  rollRate: Float32Array;

  /**
   * For the sine of the sideslip, air from the right, and what it does besides
   * for each radian of angle of attack
   */
  slip: Float32Array;
  slipForAlpha: Float32Array;

  /** The share of what the leading edges' vortices lift, both wings together */
  vortex: Float32Array;
};

/** Where a captured aircraft's lift is, out along its wing. */
export type FlightLiftSpread = {
  /** Where each strip starts, and the last ends, metres out */
  edgesMeters: Float32Array;

  /** What of a control's lift is left at each angle of attack */
  controls: Float32Array;

  /**
   * What the vortices push up with, over the dynamic pressure: every angle of a
   * Mach number, then the next's. The leading-edge flaps follow the angle
   */
  vortexSquareMeters: Float32Array;
  strips: FlightLiftStrips;
};

/** In the file's order */
const KINDS = [
  "alpha",
  "leadingEdge",
  "pull",
  "flaps",
  "roll",
  "rollRate",
  "slip",
  "slipForAlpha",
  "vortex",
] as const satisfies readonly (keyof FlightLiftStrips)[];

/**
 * Read where the lift is.
 * @param view The section
 * @param machs How many Mach numbers the file has
 * @param angles And angles of attack
 * @returns The spread
 * @internal
 */
export const readLiftSpread = (
  view: DataView,
  machs: number,
  angles: number,
): FlightLiftSpread => {
  if (view.byteLength < 4) refuseDamaged();

  const edges = view.getUint16(0, true) + 1;
  const kinds = view.getUint16(2, true);
  const controlsAt = 4 + edges * 4;
  const greatestAt = controlsAt + angles * 4;
  const vortexAt = greatestAt + (kinds + 1) * 4;
  const stripsAt = vortexAt + machs * angles * 2;
  const each = machs * edges;

  if (
    edges < 2 ||
    kinds !== KINDS.length ||
    view.byteLength !== stripsAt + kinds * each * 2
  ) {
    refuseDamaged();
  }

  const greatest = readNumbers(view, greatestAt, kinds + 1);
  const strips = Object.fromEntries(
    KINDS.map((kind, index) => [
      kind,
      readSteps(view, stripsAt + index * each * 2, each, greatest[index + 1]),
    ]),
  ) as FlightLiftStrips;

  return {
    edgesMeters: readNumbers(view, 4, edges),
    controls: readNumbers(view, controlsAt, angles),
    vortexSquareMeters: readSteps(view, vortexAt, machs * angles, greatest[0]),
    strips,
  };
};
