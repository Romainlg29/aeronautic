// Where each engine's exhaust is, laid in the air the aircraft flew through
// See docs/design/contrails.md

/**
 * The youngest age a point after the first is laid at, seconds: the first
 * is at the engine itself.
 */
export const TRAIL_MIN_AGE_SECONDS = 0.02;

/**
 * Near the engine the plume grows as a power of its age, so the points are even
 * in ln(1 + t / t₀), at least this many to each e-fold. t₀ is the age it forms
 * at: before it there is nothing to draw.
 */
export const TRAIL_POINTS_PER_EFOLD = 4;

/**
 * How far the plume has aged, in e-folds of its age past the one it forms
 * at.
 * @param ageSeconds The age, seconds
 * @param startSeconds The age it forms at, seconds
 * @returns ln(1 + t / t₀)
 */
const plumeCost = (ageSeconds: number, startSeconds: number) =>
  Math.log1p(Math.max(ageSeconds, 0) / startSeconds);

/**
 * The age the points start to spread from: the plume's, or the youngest
 * point's if it forms sooner or never.
 * @param startSeconds The age the plume forms at, seconds
 * @returns It, no younger than TRAIL_MIN_AGE_SECONDS
 */
const formationAge = (startSeconds: number) =>
  Number.isFinite(startSeconds)
    ? Math.max(startSeconds, TRAIL_MIN_AGE_SECONDS)
    : TRAIL_MIN_AGE_SECONDS;

/**
 * The ages the plume's width and ice are worked out at: evenly in its
 * ageing, ln(1 + t / t₀), from the engine out to the trail's length. They
 * stay put, so what is read between them for a puff of some age is the same
 * every frame.
 * @param points How many
 * @param lengthSeconds The oldest
 * @param startSeconds The age the plume forms at, seconds
 * @returns The ages, seconds
 * @example
 * ```tsx
 * import { trailAges } from "@aeronautic/contrails/physics";
 *
 * const result = trailAges(64, 120);
 *
 * console.log(result);
 * ```
 */
export const trailAges = (
  points: number,
  lengthSeconds: number,
  startSeconds = TRAIL_MIN_AGE_SECONDS,
): Float64Array => {
  const count = Math.max(Math.floor(points), 3);
  const oldest = Math.max(lengthSeconds, TRAIL_MIN_AGE_SECONDS * 2);
  const start = formationAge(startSeconds);
  const ages = new Float64Array(count);
  const total = plumeCost(oldest, start);

  for (let index = 1; index < count - 1; index++) {
    ages[index] = start * Math.expm1((total * index) / (count - 1));
  }

  ages[count - 1] = oldest;

  return ages;
};
