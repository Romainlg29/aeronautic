import { bisect } from "../bisect";
// The plume, drawn as the eddies it is made of
// See docs/design/contrails.md

/**
 * A probe's wander round the mean on a jet's axis, over the mean
 * @internal
 */
export const PUFF_UNMIXEDNESS = 0.23;

/**
 * How wide a puff is, over the plume: its spread shared evenly
 * @internal
 */
export const PUFF_SIZE = Math.SQRT1_2;

/**
 * Puffs to a metre times the plume's width, for a size of puff: how many
 * it takes to wander by PUFF_UNMIXEDNESS.
 * @param size The puff's width over the plume's, below one
 * @returns λ σ
 * @internal
 */
export const puffsPerWidth = (size: number) =>
  (2 * Math.PI * (1 - size * size)) /
  (PUFF_UNMIXEDNESS ** 2 * (4 * Math.PI) ** 1.5 * size ** 3);

/**
 * The same, turned round: what a puff's size is, for how many there are,
 * so the plume still wanders by PUFF_UNMIXEDNESS. Fewer puffs, bigger ones.
 * The shader does the same.
 * @param perWidth λ σ
 * @returns The puff's width over the plume's
 * @internal
 */
export const puffSize = (perWidth: number) => {
  // (1 - u²) / u³ = λ σ I² (4π)^3/2 / 2π: from one, Newton's steps only fall
  const k =
    (perWidth * PUFF_UNMIXEDNESS ** 2 * (4 * Math.PI) ** 1.5) / (2 * Math.PI);
  let size = 1;

  for (let step = 0; step < PUFF_SIZE_STEPS; step++) {
    const value = k * size ** 3 + size * size - 1;
    const slope = 3 * k * size * size + 2 * size;

    size -= value / slope;
  }

  return Math.min(Math.max(size, PUFF_SIZE_MIN), PUFF_SIZE_MAX);
};

/**
 * Newton's steps to a puff's size: six get it to 1e-6 from λ σ of 0.5 to 40
 * @internal
 */
export const PUFF_SIZE_STEPS = 6;

// A puff no smaller than a fifth of the plume, which would take hundreds to
// a width, and no bigger than the plume
/** @internal */
export const PUFF_SIZE_MIN = 0.2;
/** @internal */
export const PUFF_SIZE_MAX = 0.98;

// The finest grid puffs are left on, 2^-12 s: at Mach 2 a puff every 15 cm,
// finer than a fresh plume's 0.2 m eddies need. A puff's name is where it is
// on it, to 2^24, so the names come round every 2^12 s, 68 minutes
const FINEST_EXPONENT = -12;
const NAMES = 2 ** 24;

/**
 * One stretch of trail whose puffs are left on one grid.
 * @internal
 */
export type PuffLevel = {
  /** The grid's step, 2^exponent seconds */
  exponent: number;

  /** The ages it covers, seconds */
  from: number;
  to: number;

  /** How many of its steps make the next grid's */
  ratio: number;
};

/**
 * The plume's width at an age, metres.
 * @internal
 */
export type PlumeWidth = (ageSeconds: number) => number;

/**
 * The stretch of trail puffs are left on.
 * @internal
 */
export type PuffTrail = {
  /** The age the plume forms at */
  startSeconds: number;

  /** The trail's length */
  oldestSeconds: number;

  /** The airspeed: how far apart in the air a second is */
  speedMetersPerSecond: number;
};

/** The step the width asks for at an age, as a power of two */
const stepExponent = (sigmaMeters: number, apartMeters: number) =>
  Math.max(
    Math.floor(Math.log2(Math.max(sigmaMeters, 1e-6) / apartMeters)),
    FINEST_EXPONENT,
  );

/**
 * The grids puffs are left on along a trail: each a power of two seconds,
 * as close as the plume's width asks.
 * @param sigmaMeters The plume's width at an age
 * @param trail The stretch they are left on
 * @param perWidth λ σ, puffs to a metre times the width
 * @returns The grids, youngest first
 * @internal
 */
export const puffLevels = (
  sigmaMeters: PlumeWidth,
  trail: PuffTrail,
  perWidth: number,
): PuffLevel[] => {
  const { startSeconds, oldestSeconds, speedMetersPerSecond } = trail;
  const apartMeters = perWidth * speedMetersPerSecond;
  const levels: PuffLevel[] = [];

  if (!(apartMeters > 0) || !(oldestSeconds > startSeconds)) return levels;

  const exponentAt = (age: number) =>
    stepExponent(sigmaMeters(age), apartMeters);
  let from = startSeconds;
  let exponent = exponentAt(from);

  while (from < oldestSeconds) {
    const held = exponent;

    // Where the width has grown to ask for the next step: it only grows
    const to =
      exponentAt(oldestSeconds) > held
        ? bisect(from, oldestSeconds, (age) => exponentAt(age) > held)
        : oldestSeconds;
    const next = to < oldestSeconds ? exponentAt(to) : held;

    levels.push({ exponent: held, from, to, ratio: 2 ** (next - held) });
    from = to;
    exponent = next;
  }

  return levels;
};

/**
 * How many puffs the grids hold, at most.
 * @param levels The grids
 * @returns The count
 * @internal
 */
export const puffCount = (levels: readonly PuffLevel[]) =>
  levels.reduce(
    (total, level) =>
      total + Math.floor((level.to - level.from) / 2 ** level.exponent) + 1,
    0,
  );

/**
 * How many puffs to a width there is room for: as the turbulence asks, or
 * fewer and bigger.
 * @param sigmaMeters The plume's width at an age
 * @param trail The stretch they are left on
 * @param budget The most puffs
 * @returns λ σ, for `puffLevels`
 * @internal
 */
export const fitPuffsPerWidth = (
  sigmaMeters: PlumeWidth,
  trail: PuffTrail,
  budget: number,
): number => {
  let perWidth = puffsPerWidth(PUFF_SIZE);
  let count = puffCount(puffLevels(sigmaMeters, trail, perWidth));

  // Fewer to a width cuts the count about as much, a grid's step at a time
  for (let step = 0; step < 16 && count > budget; step++) {
    perWidth *= (0.97 * budget) / count;
    count = puffCount(puffLevels(sigmaMeters, trail, perWidth));
  }

  return perWidth;
};

/**
 * The grids for as many puffs as there is room for.
 * @param sigmaMeters The plume's width at an age
 * @param trail The stretch they are left on
 * @param budget The most puffs
 * @returns The grids
 * @internal
 */
export const fitPuffLevels = (
  sigmaMeters: PlumeWidth,
  trail: PuffTrail,
  budget: number,
): PuffLevel[] =>
  puffLevels(sigmaMeters, trail, fitPuffsPerWidth(sigmaMeters, trail, budget));

/**
 * A whole number wrapped into a range.
 * @param value The number
 * @param size The range's size
 * @returns It, from 0 up to size
 */
const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** What of a puff's ice and size is left as its grid gives way to the next */
const fade = { mass: 1, size: 1 };

/**
 * Over the second half of the grid's ages the puffs the next grid drops
 * fade, and those it keeps take their ice.
 * @param level The grid
 * @param age The puff's age, seconds
 * @param isKept Whether the next grid keeps it
 * @hot
 */
const fadePuff = (level: PuffLevel, age: number, isKept: boolean) => {
  const { from, to, ratio } = level;

  if (ratio <= 1) {
    fade.mass = 1;
    fade.size = 1;

    return;
  }

  const along = (age - from) / Math.max(to - from, 1e-9);
  const share = Math.min(Math.max((along - 0.5) * 2, 0), 1);
  const fading = 1 - share * share * (3 - 2 * share);

  fade.mass = isKept ? 1 + (ratio - 1) * (1 - fading) : fading;
  fade.size = ratio / (1 + (ratio - 1) * fading);
};

/**
 * The ages puffs are written at: a motor's trail starts where it burnt out and
 * ends where it lit.
 * @internal
 */
export type PuffSpan = {
  youngestSeconds: number;
  oldestSeconds: number;
};

const WHOLE_TRAIL: PuffSpan = { youngestSeconds: 0, oldestSeconds: Infinity };

/** What `writeLevel` writes for: the history's clock, and the ages */
const writing = { nowSeconds: 0, youngestSeconds: 0, oldestSeconds: 0 };

/**
 * Write one grid's puffs, for `writing`.
 * @param level The grid
 * @param target Four floats a puff
 * @param count How many puffs are written already
 * @returns How many are now
 * @hot
 */
const writeLevel = (
  level: PuffLevel,
  target: Float32Array,
  count: number,
): number => {
  const { nowSeconds, youngestSeconds, oldestSeconds } = writing;
  const budget = Math.floor(target.length / 4);
  const step = 2 ** level.exponent;
  const named = 2 ** (level.exponent - FINEST_EXPONENT);
  const newest = Math.floor(nowSeconds / step);
  const phase = nowSeconds - newest * step;
  const from = Math.max(level.from, youngestSeconds);
  const first = Math.max(Math.ceil((from - phase) / step), 0);

  // Each puff's name is one step below the last's, and every ratio-th is
  // kept: counted down, round their ends
  const down = named % NAMES;
  let name = wrap((newest - first) * named, NAMES);
  let turn = wrap(newest - first, level.ratio);
  let written = count;

  for (let index = first; written < budget; index++) {
    const age = phase + index * step;

    if (age >= level.to || age > oldestSeconds) break;

    fadePuff(level, age, turn === 0);

    const at = written * 4;

    target[at] = age;
    target[at + 1] = name;
    target[at + 2] = step * fade.mass;
    target[at + 3] = step * fade.size;
    name = name < down ? name - down + NAMES : name - down;
    turn = turn === 0 ? level.ratio - 1 : turn - 1;
    written++;
  }

  return written;
};

/**
 * Write each puff's age and name for now: four floats a puff, its age, its
 * name, the seconds of trail its ice stands for and the seconds apart it is
 * sized for. A puff not drawn has an age below zero.
 * @param levels The grids
 * @param nowSeconds The history's clock
 * @param target Four floats a puff
 * @param span The ages to write, all of the trail's by default
 * @returns How many puffs are drawn
 * @hot
 * @internal
 */
export const writePuffs = (
  levels: readonly PuffLevel[],
  nowSeconds: number,
  target: Float32Array,
  span: Readonly<PuffSpan> = WHOLE_TRAIL,
): number => {
  let count = 0;

  writing.nowSeconds = nowSeconds;
  writing.youngestSeconds = span.youngestSeconds;
  writing.oldestSeconds = span.oldestSeconds;

  for (const level of levels) {
    count = writeLevel(level, target, count);
  }

  target.fill(0, count * 4);

  for (let at = count * 4; at < target.length; at += 4) target[at] = -1;

  return count;
};
