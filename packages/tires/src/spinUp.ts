import { STANDARD_GRAVITY } from "@aeronautic/core";

// The wheel, spun up by the runway, and the rubber that costs
// See docs/design/tires.md

// A 747's main wheel and tire: 46.2 kg·m², 0.622 m in radius, 19 inches wide
const REFERENCE_INERTIA = 46.2;
const REFERENCE_RADIUS_METERS = 0.622;
const REFERENCE_WIDTH_METERS = 0.483;

/** And what it loses spun up from rest at 80 m/s: 16.7 g */
const REFERENCE_WEAR_KILOGRAMS = 0.0167;
const REFERENCE_WEAR_METERS_PER_SECOND = 80;

/** Rubber worn off by each joule the tread slides away */
const WEAR_KILOGRAMS_PER_JOULE =
  REFERENCE_WEAR_KILOGRAMS /
  (0.5 *
    (REFERENCE_INERTIA / REFERENCE_RADIUS_METERS ** 2) *
    REFERENCE_WEAR_METERS_PER_SECOND ** 2);

/** The water that covers the runway's texture, and so wets the whole tread */
const COVERED_METERS = 0.5e-3;

/** Water deep enough to lift a tire: 0.1 inch, the least NASA measured */
const HYDROPLANING_DEPTH_METERS = 2.54e-3;

/** What is left of the friction on a film of water: its drag on the tread */
const HYDROPLANING_FRICTION = 0.02;

// Horne's 9 and 7.7 knots for each root psi, in m/s for each root pascal
const KNOT = 1852 / 3600;
const ROOT_PSI = Math.sqrt(6894.757);
const ROLLING_FACTOR = (9 * KNOT) / ROOT_PSI;
const SPIN_UP_FACTOR = (7.7 * KNOT) / ROOT_PSI;

/**
 * A wheel and tire's moment of inertia, from its size: a 747's main wheel's,
 * scaled as a solid of the same make, by the radius to the fourth and the width.
 * @param radiusMeters The tire's radius
 * @param widthMeters Its width
 * @returns kg·m²
 * @example
 * ```tsx
 * import { wheelInertia } from "@aeronautic/tires/physics";
 *
 * console.log(wheelInertia(0.622, 0.483)); // 46.2
 * ```
 */
export const wheelInertia = (
  radiusMeters: number,
  widthMeters: number,
): number =>
  REFERENCE_INERTIA *
  (radiusMeters / REFERENCE_RADIUS_METERS) ** 4 *
  (widthMeters / REFERENCE_WIDTH_METERS);

/**
 * The speed a tire lifts off the runway at, on standing water, by Horne's rule.
 * @param pressurePascals The tire's inflation pressure
 * @param isTurning Whether it is already turning. One touching down is not,
 * and stays up at a lower speed
 * @returns m/s
 * @example
 * ```tsx
 * import { hydroplaningSpeed } from "@aeronautic/tires/physics";
 *
 * console.log(hydroplaningSpeed(1.38e6, false)); // 56 m/s, at 200 psi
 * ```
 */
export const hydroplaningSpeed = (
  pressurePascals: number,
  isTurning = true,
): number =>
  (isTurning ? ROLLING_FACTOR : SPIN_UP_FACTOR) *
  Math.sqrt(Math.max(pressurePascals, 0));

/**
 * How wet the tread runs: 0 on a dry runway, 1 once the water covers its
 * texture.
 * @param waterDepthMeters The water standing on the runway
 * @returns 0 to 1
 * @example
 * ```tsx
 * import { treadWetness } from "@aeronautic/tires/physics";
 *
 * console.log(treadWetness(0.25e-3)); // 0.5
 * ```
 */
export const treadWetness = (waterDepthMeters: number): number =>
  Math.min(Math.max(waterDepthMeters / COVERED_METERS, 0), 1);

/**
 * Whether the water carries the tire.
 * @param waterDepthMeters The water standing on the runway
 * @param speedMetersPerSecond The ground speed
 * @param liftOffMetersPerSecond From `hydroplaningSpeed`
 * @returns Whether it hydroplanes
 * @example
 * ```tsx
 * import { hydroplaningSpeed, isHydroplaning } from "@aeronautic/tires/physics";
 *
 * console.log(isHydroplaning(3e-3, 70, hydroplaningSpeed(1.38e6))); // true
 * ```
 */
export const isHydroplaning = (
  waterDepthMeters: number,
  speedMetersPerSecond: number,
  liftOffMetersPerSecond: number,
): boolean =>
  waterDepthMeters >= HYDROPLANING_DEPTH_METERS &&
  speedMetersPerSecond > liftOffMetersPerSecond;

/** The runway a tire slides on. */
export type RunwayGrip = {
  /** The sliding friction on it dry, and wet */
  dryFriction: number;
  wetFriction: number;

  /** The water standing on it, metres */
  waterDepthMeters: number;
};

/**
 * The friction a sliding tread finds.
 * @param runway The runway
 * @param hydroplanes Whether the water carries the tire
 * @returns The coefficient
 * @example
 * ```tsx
 * import { slidingFriction } from "@aeronautic/tires/physics";
 *
 * const damp = { dryFriction: 0.5, wetFriction: 0.2, waterDepthMeters: 1e-3 };
 *
 * console.log(slidingFriction(damp, false)); // 0.2
 * ```
 */
export const slidingFriction = (
  { dryFriction, wetFriction, waterDepthMeters }: RunwayGrip,
  hydroplanes: boolean,
): number =>
  hydroplanes
    ? HYDROPLANING_FRICTION
    : dryFriction +
      (wetFriction - dryFriction) * treadWetness(waterDepthMeters);

/** A tread sliding on the runway. */
export type Slide = {
  /** The wheel's inertia felt at the tread, I / r², kilograms */
  treadKilograms: number;

  /** How hard the runway drags it: friction times load, newtons */
  dragNewtons: number;

  /** How fast the tread slides, m/s */
  slipMetersPerSecond: number;

  /** What the last step slid away, joules */
  slidJoules: number;
};

/**
 * Slide a tread for a while, in place: the runway's drag takes the slip off at
 * a constant rate, and the work it does is heat. Exact for any step, so all
 * of a spin-up's heat is ½ (I / r²) V² whatever the frame rate.
 * @param slide The tread. Its slip and `slidJoules` are written
 * @param seconds How long
 * @example
 * ```tsx
 * import { slideTread } from "@aeronautic/tires/physics";
 *
 * const slide = {
 *   treadKilograms: 40,
 *   dragNewtons: 30_000,
 *   slipMetersPerSecond: 70,
 *   slidJoules: 0,
 * };
 *
 * slideTread(slide, 1);
 * console.log(slide.slidJoules); // 98,000 J
 * ```
 * @hot
 */
export const slideTread = (slide: Slide, seconds: number) => {
  const { treadKilograms, dragNewtons, slipMetersPerSecond } = slide;
  const slowing = dragNewtons / treadKilograms;
  const sliding =
    slowing > 0 ? Math.min(slipMetersPerSecond / slowing, seconds) : 0;

  slide.slidJoules =
    dragNewtons *
    (slipMetersPerSecond * sliding - 0.5 * slowing * sliding * sliding);
  slide.slipMetersPerSecond = Math.max(
    slipMetersPerSecond - slowing * sliding,
    0,
  );
};

/**
 * How long the runway takes to spin a wheel up.
 * @param slide The tread, as it touches
 * @returns Seconds
 * @example
 * ```tsx
 * import { spinUpSeconds } from "@aeronautic/tires/physics";
 *
 * const seconds = spinUpSeconds({
 *   treadKilograms: 40,
 *   dragNewtons: 30_000,
 *   slipMetersPerSecond: 70,
 *   slidJoules: 0,
 * });
 *
 * console.log(seconds); // 0.09
 * ```
 */
export const spinUpSeconds = ({
  treadKilograms,
  dragNewtons,
  slipMetersPerSecond,
}: Slide): number => (slipMetersPerSecond * treadKilograms) / dragNewtons;

/**
 * The rubber a slide takes off the tread.
 * @param joules The work done sliding
 * @returns Kilograms
 * @example
 * ```tsx
 * import { rubberWorn } from "@aeronautic/tires/physics";
 *
 * console.log(rubberWorn(98_000)); // 4.4 g
 * ```
 */
export const rubberWorn = (joules: number): number =>
  joules * WEAR_KILOGRAMS_PER_JOULE;

/**
 * The load on one of an aircraft's main tires, its weight shared out.
 * @param massKilograms The aircraft's landing mass
 * @param mainTires How many main tires it has
 * @returns Newtons
 * @example
 * ```tsx
 * import { tireLoad } from "@aeronautic/tires/physics";
 *
 * console.log(tireLoad(66_000, 4)); // an A320's, landing
 * ```
 */
export const tireLoad = (massKilograms: number, mainTires: number): number =>
  (massKilograms * STANDARD_GRAVITY) / mainTires;
