import type { EngineSoundAirframe } from "./boomOptions";

/**
 * How an aircraft's volume and lift are spread along it, as the sound that
 * leaves for each side of it adds them up. `readFlightData` of
 * `@aeronautic/flight-model` reads one from a captured aircraft.
 */
export type BoomShape = {
  /** The Mach numbers it was cut at, growing */
  machs: Float32Array;

  /** Which way the sound leaves: 0 straight down, π straight up. Growing */
  directionsRadians: Float32Array;

  /** How long each cut is: every direction of a Mach number, then the next's */
  lengthsMeters: Float32Array;

  /** Each cut's areas, evenly from nose to tail, one cut after the other */
  areasSquareMeters: Float32Array;

  /** How much of the lift is ahead of each of those places, 1 being all */
  liftShares: Float32Array;
};

/** An aircraft as one listener hears it. */
export type HeardShape = {
  lengthMeters: number;

  /** Its volume's areas and its lift's together, evenly from nose to tail */
  areasSquareMeters: Float32Array;
};

const PLACES = 61;

/**
 * An airframe nothing more is known of: its area swells and shrinks as a
 * parabola's, and its lift grows smoothly from nose to tail.
 * @param airframe Its size
 * @returns The same cut for every Mach number and direction
 * @internal
 */
export const plainShape = ({
  lengthMeters,
  crossSectionSquareMeters,
}: EngineSoundAirframe): BoomShape => {
  const areasSquareMeters = new Float32Array(PLACES);
  const liftShares = new Float32Array(PLACES);

  for (let place = 0; place < PLACES; place++) {
    const along = place / (PLACES - 1);
    const across = 4 * along * (1 - along);

    areasSquareMeters[place] = crossSectionSquareMeters * across * across;
    liftShares[place] = along * along * (3 - 2 * along);
  }

  return {
    machs: Float32Array.of(1),
    directionsRadians: Float32Array.of(0),
    lengthsMeters: Float32Array.of(lengthMeters),
    areasSquareMeters,
    liftShares,
  };
};

/** The step of an axis a value is on, and how far along it: 0 to 1. */
const between = (axis: Float32Array, value: number) => {
  const last = axis.length - 1;
  let step = 0;

  while (step < last - 1 && axis[step + 1] <= value) step++;

  const share =
    last > 0 ? (value - axis[step]) / (axis[step + 1] - axis[step]) : 0;

  return { step, share: Math.min(Math.max(share, 0), 1) };
};

/**
 * What a listener hears of an aircraft: in a straight line between the cuts
 * nearest to its Mach number and to where the listener is.
 * @param shape The aircraft's cuts
 * @param mach Its Mach number
 * @param directionRadians Where the listener is round it, 0 being below
 * @param liftArea What its lift counts as, all of it, in m²
 * @returns The cut
 * @internal
 */
export const hearShape = (
  shape: BoomShape,
  mach: number,
  directionRadians: number,
  liftArea: number,
): HeardShape => {
  const { areasSquareMeters: areas, liftShares, lengthsMeters } = shape;
  const directions = shape.directionsRadians.length;
  const places = areas.length / lengthsMeters.length;
  const onMachs = between(shape.machs, mach);
  const round = between(shape.directionsRadians, directionRadians);
  const heard = new Float32Array(places);
  let lengthMeters = 0;

  for (let corner = 0; corner < 4; corner++) {
    const faster = corner >> 1;
    const further = corner & 1;
    const weight =
      (faster ? onMachs.share : 1 - onMachs.share) *
      (further ? round.share : 1 - round.share);

    if (weight === 0) continue;

    const cut = (onMachs.step + faster) * directions + round.step + further;
    const start = cut * places;

    lengthMeters += weight * lengthsMeters[cut];

    for (let place = 0; place < places; place++) {
      heard[place] +=
        weight * (areas[start + place] + liftArea * liftShares[start + place]);
    }
  }

  return { lengthMeters, areasSquareMeters: heard };
};
