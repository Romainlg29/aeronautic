import { refuseDamaged } from "./refuse";

const STEPS = 32_767;
const HEADER_BYTES = 6;

/**
 * How a captured aircraft's volume and lift are spread along it, as the sound
 * that leaves for each side of it adds them up.
 */
export type CapturedBoom = {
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

const readFloats = (view: DataView, at: number, count: number) => {
  const numbers = new Float32Array(count);

  for (let index = 0; index < count; index++) {
    numbers[index] = view.getFloat32(at + index * 4, true);
  }

  return numbers;
};

/** The greatest of a curve, then each place as a share of it. */
const readCurve = (view: DataView, at: number, into: Float32Array) => {
  const step = view.getFloat32(at, true) / STEPS;

  for (let place = 0; place < into.length; place++) {
    into[place] = view.getInt16(at + 4 + place * 2, true) * step;
  }
};

const isFinite = (numbers: Float32Array) =>
  numbers.every((value) => Number.isFinite(value));

const isGrowing = (axis: Float32Array) =>
  axis.every((value, index) => index === 0 || value > axis[index - 1]);

const isSound = (boom: CapturedBoom) =>
  Object.values(boom).every((numbers) => isFinite(numbers)) &&
  isGrowing(boom.machs) &&
  isGrowing(boom.directionsRadians) &&
  boom.lengthsMeters.every((length) => length > 0);

/**
 * Read the section a sonic boom is worked out from.
 * @param view The section, if the file has one
 * @returns What it holds, or null
 * @internal
 */
export const readBoom = (view: DataView | undefined): CapturedBoom | null => {
  if (!view) return null;
  if (view.byteLength < HEADER_BYTES) return refuseDamaged();

  const machs = view.getUint16(0, true);
  const directions = view.getUint16(2, true);
  const places = view.getUint16(4, true);
  const cuts = machs * directions;
  const cutsAt = HEADER_BYTES + (machs + directions) * 4;
  const curveBytes = 4 + places * 2;
  const cutBytes = 4 + curveBytes * 2;

  if (
    cuts === 0 ||
    places < 2 ||
    view.byteLength !== cutsAt + cuts * cutBytes
  ) {
    return refuseDamaged();
  }

  const boom: CapturedBoom = {
    machs: readFloats(view, HEADER_BYTES, machs),
    directionsRadians: readFloats(view, HEADER_BYTES + machs * 4, directions),
    lengthsMeters: new Float32Array(cuts),
    areasSquareMeters: new Float32Array(cuts * places),
    liftShares: new Float32Array(cuts * places),
  };

  for (let cut = 0; cut < cuts; cut++) {
    const at = cutsAt + cut * cutBytes;
    const start = cut * places;
    const end = start + places;

    boom.lengthsMeters[cut] = view.getFloat32(at, true);
    readCurve(view, at + 4, boom.areasSquareMeters.subarray(start, end));
    readCurve(view, at + 4 + curveBytes, boom.liftShares.subarray(start, end));
  }

  return isSound(boom) ? boom : refuseDamaged();
};
