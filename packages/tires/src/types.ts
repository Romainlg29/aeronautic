import type { Object3D, Plane } from "three";

/**
 * Where a wheel is: its axle in the aircraft's frame, in metres, or a node of
 * the model whose position is read every frame.
 */
export type TireMount = readonly [number, number, number] | Object3D;

/**
 * One tire. It is read every frame, so a physics engine can write `isOnGround`
 * and `loadNewtons` to it.
 */
export type Tire = {
  /** The middle of its axle */
  at: TireMount;

  /** Its radius, 0.38 m by default, a fighter's main tire's */
  radiusMeters?: number;

  /** Its width, 0.25 m by default */
  widthMeters?: number;

  /**
   * Its inflation pressure, 1.4 MPa by default, about 200 psi: with it goes the
   * speed it hydroplanes at
   */
  pressurePascals?: number;

  /**
   * The wheel's and the tire's moment of inertia, kg·m². Left out, from the
   * size, as a 747's
   */
  momentOfInertiaKilogramSquareMeters?: number;

  /**
   * The load on it, 60 kN by default. It sets how long the spin-up takes, not
   * how much smoke it makes
   */
  loadNewtons?: number;

  /**
   * Whether it is on the ground, when the app knows. Left out, it is once it
   * reaches the `ground`
   */
  isOnGround?: boolean;
};

/**
 * The runway.
 */
export type TireRunway = {
  /** How high the ground is, world y, metres. 0 by default */
  groundY: number;

  /**
   * The ground as a plane in world space, its normal up, over `groundY`: for a
   * runway that slopes, or one on a globe. Read every frame, so it can be moved
   * in place. null by default
   */
  ground: Plane | null;

  /**
   * The water standing on it, over its texture, in metres. 0 is dry; 3 mm is a
   * runway in heavy rain
   */
  waterDepthMeters: number;

  /** A sliding tread's friction on it dry, and wet */
  dryFriction: number;
  wetFriction: number;
};

/**
 * The air over the runway.
 */
export type TireAir = {
  /** Metres above sea level. A `Flight`'s wins */
  altitudeMeters: number;

  /** The wind over the runway, in world space, m/s: it carries the smoke */
  windMetersPerSecond: readonly [number, number, number];

  /**
   * How turbulent the air is, its dissipation rate ε, m²/s³: about 0.05 two
   * metres over the ground in a light breeze
   */
  turbulenceSquareMetersPerCubicSecond: number;
};

/**
 * How the smoke and the spray are lit, as contrails are.
 */
export type TireLook = {
  /** Which way the sunlight comes from, in world space: towards the sun */
  sunDirection: readonly [number, number, number];

  /** The sun's colour, linear, and brightness, in the scene's light units */
  sunColor: readonly [number, number, number];
  sunIntensity: number;

  /** The sky's light, the same from every direction */
  skyColor: readonly [number, number, number];
  skyIntensity: number;
};

/**
 * A dry runway at y = 0, its friction a tire's sliding on concrete.
 * @internal
 */
export const defaultTireRunway = (): TireRunway => ({
  groundY: 0,
  ground: null,
  waterDepthMeters: 0,
  dryFriction: 0.5,
  wetFriction: 0.2,
});

/**
 * Still air at sea level, as turbulent as over a runway.
 * @internal
 */
export const defaultTireAir = (): TireAir => ({
  altitudeMeters: 0,
  windMetersPerSecond: [0, 0, 0],
  turbulenceSquareMetersPerCubicSecond: 0.05,
});

/**
 * A bright day, as contrails'.
 * @internal
 */
export const defaultTireLook = (): TireLook => ({
  sunDirection: [0.4, 0.8, 0.3],
  sunColor: [1, 0.96, 0.9],
  sunIntensity: 3,
  skyColor: [0.55, 0.68, 0.9],
  skyIntensity: 1,
});

/**
 * How finely the smoke and the spray are drawn.
 */
export type TireQuality = {
  /** The most puffs in the air. The oldest go first */
  puffs: number;

  /** How far apart a tire leaves them along the runway, metres */
  spacingMeters: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const TIRE_QUALITY = {
  low: { puffs: 768, spacingMeters: 1 },
  medium: { puffs: 1536, spacingMeters: 0.6 },
  high: { puffs: 3072, spacingMeters: 0.4 },
  ultra: { puffs: 6144, spacingMeters: 0.25 },
} as const satisfies Record<string, TireQuality>;

/** A quality preset's name */
export type TireQualityName = keyof typeof TIRE_QUALITY;

/**
 * A quality by name, or its fields over `high`.
 * @param quality The name, or the fields
 * @returns Every field
 * @example
 * ```tsx
 * import { resolveTireQuality } from "@aeronautic/tires";
 *
 * console.log(resolveTireQuality("low").puffs); // 768
 * ```
 */
export const resolveTireQuality = (
  quality: TireQualityName | Partial<TireQuality> = "high",
): TireQuality =>
  typeof quality === "string"
    ? TIRE_QUALITY[quality]
    : { ...TIRE_QUALITY.high, ...quality };
