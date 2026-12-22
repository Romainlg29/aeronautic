// The glare round a light: the eye's own scatter
// See docs/design/core.md

/** The equation's smallest angle, degrees: inside it, the light's own disc */
export const GLARE_MIN_DEGREES = 0.1;

/** Its largest */
export const GLARE_MAX_DEGREES = 100;

/**
 * The eye the glare is for.
 */
export type Observer = {
  /** In years. Glare grows with age, as the lens yellows and clouds */
  ageYears: number;

  /**
   * The eyes' pigmentation: 0 for very dark eyes, 0.5 for brown, 1 for blue
   * or green. Lighter eyes let more light through the iris and the wall of
   * the eye, which scatters it widely
   */
  pigmentation: number;
};

/**
 * The CIE 146 general disability glare equation.
 * @param thetaDegrees The angle from the light, degrees, clamped to 0.1 to 100
 * @param observer The eye
 * @returns The veil's luminance per lux at the eye, cd/m² per lx = sr⁻¹
 * @example
 * ```tsx
 * import { glarePsf } from "@aeronautic/core";
 *
 * glarePsf(1, { ageYears: 30, pigmentation: 0.5 });
 * ```
 */
export const glarePsf = (thetaDegrees: number, observer: Observer): number => {
  const theta = Math.min(
    Math.max(thetaDegrees, GLARE_MIN_DEGREES),
    GLARE_MAX_DEGREES,
  );

  return veil(theta, ageFactor(observer), observer.pigmentation);
};

/**
 * How much more an eye scatters for its age.
 * @param observer The eye
 * @returns 1 + (A/62.5)⁴
 */
const ageFactor = (observer: Observer): number =>
  1 + (observer.ageYears / 62.5) ** 4;

/**
 * The equation itself, for an eye already worked out.
 * @param theta The angle, degrees, within its range
 * @param age The eye's `ageFactor`
 * @param pigmentation Its pigmentation
 * @returns The veil's luminance per lux at the eye
 */
const veil = (theta: number, age: number, pigmentation: number): number => {
  const theta2 = theta * theta;

  return (
    10 / (theta2 * theta) +
    (5 / theta2 + (0.1 * pigmentation) / theta) * age +
    0.0025 * pigmentation
  );
};

/**
 * How much of the light the eye scatters beyond 0.1°: the equation over the
 * sphere's band from 0.1° to 100°.
 * @param observer The eye
 * @returns A share of the light, 0 to 1
 * @example
 * ```tsx
 * import { glareScattered } from "@aeronautic/core";
 *
 * glareScattered({ ageYears: 30, pigmentation: 0.5 });
 * ```
 */
export const glareScattered = (observer: Observer): number => {
  // Evenly in ln θ, where the equation is smooth
  const steps = 2048;
  const low = Math.log(GLARE_MIN_DEGREES);
  const high = Math.log(GLARE_MAX_DEGREES);
  let sum = 0;

  for (let step = 0; step < steps; step++) {
    const thetaDegrees = Math.exp(low + ((step + 0.5) * (high - low)) / steps);
    const theta = (thetaDegrees * Math.PI) / 180;

    // dΩ = 2π sin θ dθ, and dθ = θ d(ln θ)
    sum +=
      glarePsf(thetaDegrees, observer) *
      2 *
      Math.PI *
      Math.sin(theta) *
      theta *
      ((high - low) / steps);
  }

  return Math.min(sum, 1);
};

/**
 * The luminance of the light's own disc, per lux at the eye: what is not
 * scattered, spread over a disc of 0.1°, or over the pixel if that is wider.
 * @param observer The eye
 * @param radiusDegrees The disc's angular radius: 0.1°, or a pixel's
 * @returns cd/m² per lx
 * @example
 * ```tsx
 * import { glareCore } from "@aeronautic/core";
 *
 * glareCore({ ageYears: 30, pigmentation: 0.5 });
 * ```
 */
export const glareCore = (
  observer: Observer,
  radiusDegrees = GLARE_MIN_DEGREES,
) => {
  const radius = (Math.max(radiusDegrees, GLARE_MIN_DEGREES) * Math.PI) / 180;
  const solidAngle = 2 * Math.PI * (1 - Math.cos(radius));

  return (1 - glareScattered(observer)) / solidAngle;
};

/**
 * How far from a light its glare is worth drawing: where the veil it adds
 * falls below a luminance.
 * @param illuminanceLx The light at the eye, lux
 * @param floor The faintest luminance worth drawing, cd/m²
 * @param observer The eye
 * @returns Degrees, 0.1 to 100
 * @example
 * ```tsx
 * import { glareRadius } from "@aeronautic/core";
 *
 * glareRadius(0.01, 0.001, { ageYears: 30, pigmentation: 0.5 });
 * ```
 */
export const glareRadius = (
  illuminanceLx: number,
  floor: number,
  observer: Observer,
): number => {
  if (illuminanceLx <= 0) return GLARE_MIN_DEGREES;

  const target = floor / illuminanceLx;

  if (glarePsf(GLARE_MAX_DEGREES, observer) >= target) return GLARE_MAX_DEGREES;
  if (glarePsf(GLARE_MIN_DEGREES, observer) <= target) return GLARE_MIN_DEGREES;

  // The equation only falls with θ: bisect in ln θ
  const age = ageFactor(observer);
  const pigmentation = observer.pigmentation;
  let low = Math.log(GLARE_MIN_DEGREES);
  let high = Math.log(GLARE_MAX_DEGREES);

  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2;

    if (veil(Math.exp(middle), age, pigmentation) > target) low = middle;
    else high = middle;
  }

  return Math.exp(high);
};
