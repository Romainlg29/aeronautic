// The position lights, as CS 25 and FAR Part 25 specify them
// See docs/design/lights.md

/**
 * Which of the three: the left (red), the right (green) or the aft (white)
 */
export type NavigationSide = "left" | "right" | "aft";

/**
 * The left and right lights' minimum horizontal intensity, in candela, from
 * dead ahead (25.1391): 40 to 10°, 30 to 20°, 5 to 110°. Joined at each
 * band's far edge at its own minimum, so the curve never dips below one.
 */
export const NAV_FORWARD_CANDELAS: readonly (readonly [number, number])[] = [
  [0, 40],
  [10, 40],
  [20, 30],
  [110, 5],
];

/**
 * The aft light's minimum, 110° to 180° from dead ahead (25.1391)
 */
export const NAV_AFT_CANDELAS = 20;

/**
 * The share of the horizontal minimum a light must give above and below the
 * horizontal plane (25.1393): 1 in it, 0.9 to 5°, 0.8 to 10°, 0.7 to 15°, 0.5
 * to 20°, 0.3 to 30°, 0.1 to 40° and 0.05 to 90°. Joined as the horizontal.
 */
export const NAV_VERTICAL: readonly (readonly [number, number])[] = [
  [0, 1],
  [5, 0.9],
  [10, 0.8],
  [15, 0.7],
  [20, 0.5],
  [30, 0.3],
  [40, 0.1],
  [90, 0.05],
];

/**
 * Each light's dihedral angle, as azimuths from dead ahead (25.1387)
 */
export const NAV_ARC_DEGREES: Readonly<
  Record<NavigationSide, readonly [number, number]>
> = {
  left: [0, 110],
  right: [-110, 0],
  aft: [110, 250],
};

/**
 * The most a light may give in its neighbours' dihedral angles, in candela
 * (25.1395): in area A, 10° to 20° past its own edge, and in area B, beyond.
 * Within 10° of the edge the rule leaves it free.
 */
export const NAV_OVERLAP_CANDELAS: Readonly<
  Record<
    NavigationSide,
    Partial<Record<NavigationSide, readonly [number, number]>>
  >
> = {
  left: { right: [10, 1], aft: [5, 1] },
  right: { left: [10, 1], aft: [5, 1] },
  aft: { left: [5, 1], right: [5, 1] },
};

/**
 * Past this many degrees beyond its edge, area A starts; past twice, B
 */
export const NAV_AREA_A_DEGREES = 10;

/**
 * A curve through points, linearly between them, held flat past its ends.
 * @param points [x, y] pairs, x ascending
 * @param x Where to read it
 * @returns y
 * @example
 * ```tsx
 * import { piecewise } from "@aeronautic/lights/physics";
 *
 * const result = piecewise(
 *   [
 *     [0, 40],
 *     [10, 30],
 *   ],
 *   5,
 * );
 *
 * console.log(result);
 * ```
 */
export const piecewise = (
  points: readonly (readonly [number, number])[],
  x: number,
): number => {
  if (x <= points[0][0]) return points[0][1];

  for (let index = 1; index < points.length; index++) {
    const [x1, y1] = points[index];

    if (x <= x1) {
      const [x0, y0] = points[index - 1];

      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }

  return points.at(-1)![1];
};

/**
 * An angle wrapped into (-180, 180].
 * @param degrees Any angle
 * @returns The same direction
 * @example
 * ```tsx
 * import { wrapDegrees } from "@aeronautic/lights/physics";
 *
 * const result = wrapDegrees(270);
 *
 * console.log(result);
 * ```
 */
export const wrapDegrees = (degrees: number): number => {
  const wrapped = degrees - 360 * Math.floor((degrees + 180) / 360);

  return wrapped === -180 ? 180 : wrapped;
};

/**
 * Which light's dihedral angle an azimuth is in.
 * @param azimuthDegrees From dead ahead, positive to the left
 * @returns The side
 * @example
 * ```tsx
 * import { navigationArea } from "@aeronautic/lights/physics";
 *
 * const result = navigationArea(30);
 *
 * console.log(result);
 * ```
 */
export const navigationArea = (azimuthDegrees: number): NavigationSide => {
  const azimuth = wrapDegrees(azimuthDegrees);

  if (Math.abs(azimuth) > 110) return "aft";

  return azimuth >= 0 ? "left" : "right";
};

/**
 * How far an azimuth is outside a light's dihedral angle.
 * @param side The light
 * @param azimuthDegrees From dead ahead, positive to the left
 * @returns Degrees past the nearest edge, zero inside, and that edge's azimuth
 */
const beyond = (
  side: NavigationSide,
  azimuthDegrees: number,
): { degrees: number; edge: number } => {
  const [from, to] = NAV_ARC_DEGREES[side];
  const centre = (from + to) / 2;
  const half = (to - from) / 2;
  const off = wrapDegrees(azimuthDegrees - centre);

  return {
    degrees: Math.max(Math.abs(off) - half, 0),
    edge: wrapDegrees(off >= 0 ? to : from),
  };
};

/**
 * A light's least horizontal intensity at an azimuth inside its own angle.
 * @param side The light
 * @param azimuthDegrees From dead ahead, positive to the left
 * @returns Candela
 */
const horizontalMinimum = (side: NavigationSide, azimuthDegrees: number) =>
  side === "aft"
    ? NAV_AFT_CANDELAS
    : piecewise(NAV_FORWARD_CANDELAS, Math.abs(wrapDegrees(azimuthDegrees)));

/**
 * The share of the horizontal intensity a light gives at an elevation.
 * @param elevationDegrees Above or below the horizontal plane
 * @returns 0.05 to 1
 * @example
 * ```tsx
 * import { navigationVertical } from "@aeronautic/lights/physics";
 *
 * const result = navigationVertical(15);
 *
 * console.log(result);
 * ```
 */
export const navigationVertical = (elevationDegrees: number): number =>
  piecewise(NAV_VERTICAL, Math.min(Math.abs(elevationDegrees), 90));

/**
 * Between two values geometrically, or linearly if either is zero.
 * @param from At t = 0
 * @param to At t = 1
 * @param share 0 to 1
 * @returns The value
 */
const geometric = (from: number, to: number, share: number) =>
  from > 0 && to > 0 ? from * (to / from) ** share : from + (to - from) * share;

/**
 * How much light a position light gives, against the rule's limits.
 */
export type NavigationStrength = {
  /** How many times the minimum it gives inside its angle */
  intensityScale: number;

  /** How much of the allowed spill it gives outside, 0 to 1 */
  spill: number;
};

const NO_SPILL: readonly [number, number] = [0, 0];

const AT_MINIMUM: NavigationStrength = { intensityScale: 1, spill: 1 };

/**
 * A position light's intensity towards a direction: the rule's minimum
 * inside its dihedral angle, and past its edges the spill it allows.
 * @param side The light
 * @param azimuthDegrees From dead ahead, positive to the left
 * @param elevationDegrees Above the horizontal plane, negative below
 * @param dials How much more than the minimum it gives. None by default
 * @returns Candela
 * @hot
 * @example
 * ```tsx
 * import { navigationIntensity } from "@aeronautic/lights/physics";
 *
 * const result = navigationIntensity("right", 30, 5);
 *
 * console.log(result);
 * ```
 */
export const navigationIntensity = (
  side: NavigationSide,
  azimuthDegrees: number,
  elevationDegrees: number,
  { intensityScale: scale, spill }: NavigationStrength = AT_MINIMUM,
): number => {
  const vertical = navigationVertical(elevationDegrees);
  const { degrees, edge } = beyond(side, azimuthDegrees);

  if (degrees <= 0) {
    return scale * horizontalMinimum(side, azimuthDegrees) * vertical;
  }

  // Past an edge: from what the light gives there, down to area A's limit
  // 10° on and area B's at 20°, and held at B's beyond
  const area = navigationArea(azimuthDegrees);
  const limits = NAV_OVERLAP_CANDELAS[side][area] ?? NO_SPILL;
  const atEdge = scale * horizontalMinimum(side, edge);
  const cutoffA = Math.min(atEdge, Math.max(spill, 0) * limits[0]);
  const cutoffB = Math.min(cutoffA, Math.max(spill, 0) * limits[1]);

  const areas = degrees / NAV_AREA_A_DEGREES;

  if (areas <= 1) return geometric(atEdge, cutoffA, areas) * vertical;
  if (areas <= 2) return geometric(cutoffA, cutoffB, areas - 1) * vertical;

  return cutoffB * vertical;
};
