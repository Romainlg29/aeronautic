import type { HeardShape } from "./boomShape";

// The pressure an aircraft leaves in the air, and how it steepens on its way
// See docs/design/engine-sound.md, "The sonic boom"

/** Points past the tail, further and further apart. */
const WAKE_POINTS = 24;

/** Samples the shocks are looked for in. */
const LOOKED_AT = 512;

/**
 * The front shock is where the pressure first gets to this share of its most,
 * and the rear one where it was last at this share of its least.
 */
const SHOCK_SHARE = 0.1;

/**
 * A sonic boom's pressure along the line flown, as Whitham's F function. It is
 * kept as a curve that folds over itself: `sampleSignature` finds the shocks.
 * @internal
 */
type Curve = {
  /** Where each point of it has come to, metres aft of the first sound's */
  meters: Float64Array;

  /** The F function there, and what decides which fold is heard */
  strengths: Float64Array;
  potentials: Float64Array;
};

/** The same with its shocks found. @internal */
export type BoomSignature = Curve & {
  /** The most it reaches, where it starts, and where its two shocks are */
  peak: number;
  firstMeters: number;
  frontMeters: number;
  rearMeters: number;
};

/**
 * The F function added up from the nose to a point behind it: Abel's integral
 * of the areas' slope.
 */
const disturbance = (areas: Float32Array, step: number, meters: number) => {
  let root = Math.sqrt(meters);
  let sum = 0;

  // Between two places the area goes in a straight line, summed exactly
  for (let place = 1; place < areas.length && root > 0; place++) {
    const next = Math.sqrt(Math.max(meters - place * step, 0));

    sum += (areas[place] - areas[place - 1]) * (root - next);
    root = next;
  }

  return sum / (Math.PI * step);
};

/**
 * The F function, added up at two points a place, and on past the tail as far
 * as the rear shock can fall behind.
 */
const lookAlong = (
  { lengthMeters, areasSquareMeters: areas }: HeardShape,
  aging: number,
) => {
  const step = lengthMeters / (areas.length - 1);
  const onAircraft = 2 * areas.length - 1;
  const along = new Float64Array(onAircraft + WAKE_POINTS);
  const sums = new Float64Array(along.length);
  let most = 0;

  for (let point = 1; point < onAircraft; point++) {
    along[point] = (point * step) / 2;
    sums[point] = disturbance(areas, step, along[point]);
    most = Math.max(most, sums[point]);
  }

  // The shocks of an N wave are this far from its middle
  const reach = lengthMeters + 2 * Math.sqrt(2 * aging * most);

  for (let point = 1; point <= WAKE_POINTS; point++) {
    const at = onAircraft + point - 1;

    along[at] = lengthMeters + reach * (point / WAKE_POINTS) ** 2;
    sums[at] = disturbance(areas, step, along[at]);
  }

  return { along, sums };
};

/**
 * The pressure at even steps. Where the curve folds the air holds the fold of
 * the highest potential, which puts each shock where its areas balance.
 * @param signature The curve
 * @param from Where the first sample is, in metres
 * @param step How far apart they are, in metres
 * @param count How many
 * @returns The F function at each
 * @internal
 */
export const sampleSignature = (
  { meters, strengths, potentials }: Curve,
  from: number,
  step: number,
  count: number,
): Float32Array<ArrayBuffer> => {
  const samples = new Float32Array(count);
  const best = new Float64Array(count);
  const last = count - 1;

  // Ahead of the first sound nothing has moved, and past it all has
  best.fill(-Infinity, Math.min(Math.max(Math.ceil(-from / step), 0), count));

  for (let point = 1; point < meters.length; point++) {
    const start = meters[point - 1];
    const span = meters[point] - start;

    // The fold that runs back is under the two it joins
    if (span <= 0) continue;

    const strength = strengths[point - 1];
    const slope = (strengths[point] - strength) / span;
    const low = Math.max(Math.ceil((start - from) / step), 0);
    const high = Math.min(Math.floor((start + span - from) / step), last);

    for (let at = low; at <= high; at++) {
      const past = from + at * step - start;
      const here = strength + slope * past;
      // The strength is the potential's own slope
      const potential = potentials[point - 1] + (past * (strength + here)) / 2;

      if (potential > best[at]) {
        best[at] = potential;
        samples[at] = here;
      }
    }
  }

  return samples;
};

/**
 * Where the first of a curve is heard: ahead of there its potential is under
 * the still air's, which is none.
 */
const findFirst = ({ meters, strengths, potentials }: Curve): number => {
  let first = 0;

  for (let point = 1; point < meters.length; point++) {
    const start = meters[point - 1];
    const from = strengths[point - 1];
    const to = strengths[point];
    const slope = (to - from) / (meters[point] - start);
    // The potential is a parabola of the strength: this is where it is none
    const square = from * from - 2 * slope * potentials[point - 1];
    const strength = Math.sqrt(Math.max(square, 0));

    if (strength > Math.min(from, to) && strength <= Math.max(from, to)) {
      first = Math.min(first, start + (strength - from) / slope);
    }
  }

  return first;
};

/**
 * The pressure an aircraft leaves, as it is after some way through the air.
 * @param shape The aircraft, as the listener hears it
 * @param aging How far stronger air has run ahead, in metres for each unit of
 *   the F function
 * @returns The curve and its shocks
 * @internal
 */
export const ageSignature = (
  shape: HeardShape,
  aging: number,
): BoomSignature => {
  const { along, sums } = lookAlong(shape, aging);
  const points = along.length;
  const meters = new Float64Array(points);
  const strengths = new Float64Array(points);
  const potentials = new Float64Array(points);
  let sum = 0;

  for (let point = 1; point < points; point++) {
    const before = point - 1;
    const after = Math.min(point + 1, points - 1);
    const strength =
      (sums[after] - sums[before]) / (along[after] - along[before]);

    // Added up again, or it would not be the sum of these very strengths
    sum +=
      ((strength + strengths[before]) / 2) * (along[point] - along[before]);
    strengths[point] = strength;
    meters[point] = along[point] - aging * strength;
    potentials[point] = sum - (aging * strength * strength) / 2;
  }

  const curve = { meters, strengths, potentials };
  const first = findFirst(curve);
  const apart = (meters[points - 1] - first) / LOOKED_AT;
  const samples = sampleSignature(curve, first, apart, LOOKED_AT);
  let peak = 0;
  let trough = 0;

  for (let at = 0; at < LOOKED_AT; at++) {
    peak = Math.max(peak, samples[at]);
    trough = Math.min(trough, samples[at]);
  }

  let front = 0;
  let rear = LOOKED_AT - 1;

  while (front < rear && samples[front] < SHOCK_SHARE * peak) front++;
  while (rear > front && samples[rear] > SHOCK_SHARE * trough) rear--;

  return {
    ...curve,
    peak,
    firstMeters: first,
    frontMeters: first + front * apart,
    rearMeters: first + rear * apart,
  };
};
