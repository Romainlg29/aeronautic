import type { SurfaceName, RotorSurface } from "./surfaces";

// What a rotor is, what it is doing, and the air, ground and light round it
// See docs/design/rotor.md

/** What the rotor is: its size, its blades and what it carries. */
export type RotorGeometry = {
  /** From the hub to a blade's tip, metres */
  radiusMeters: number;

  /** How many blades */
  blades: number;

  /** How wide a blade is, metres */
  chordMeters: number;

  /** Where the blades start, from the hub's middle, metres */
  rootMeters: number;

  /** How far the blades rise from the disc as they lift, radians */
  coningRadians: number;

  /** How much less a blade's tip is pitched than its root, radians */
  twistRadians: number;

  /**
   * How far the blades are turned to the disc at three quarters of the radius,
   * radians. A propeller's go from about 0.25 on the ground to 0.8 flying fast
   */
  bladePitchRadians: number;

  /** Whether it turns clockwise, seen from above. American ones do not */
  clockwise: boolean;

  /** What it holds up, kilograms: the aircraft, or its share of it */
  massKilograms: number;
};

/** What the rotor is doing. */
export type RotorFlight = {
  /** How fast it turns, radians per second. 0 is stopped */
  rotorSpeedRadiansPerSecond: number;

  /**
   * What it lifts with, newtons: on the ground, less than the weight. null
   * takes the weight times the load factor
   */
  thrustNewtons: number | null;

  airspeedMetersPerSecond: number;
  angleOfAttackRadians: number;
  sideslipRadians: number;

  /** What it lifts over its weight: 1 in a hover */
  loadFactor: number;
};

/** The air it turns in. */
export type RotorAir = {
  /** Metres above sea level */
  altitudeMeters: number;

  /** How much warmer the day is than the standard one, kelvin */
  temperatureOffsetKelvin: number;

  /** 0 to 1. The tip vortices condense in moist air */
  relativeHumidity: number;
};

/** The ground under it. */
export type RotorGround = {
  /** How high the ground or the sea is under it, in the world's y, metres */
  groundY: number;

  /** What it is made of: a name, or the numbers over dust's */
  surface: SurfaceName | Partial<RotorSurface>;

  /** The wind, in the world's axes, metres per second */
  windMetersPerSecond: readonly [number, number, number];
};

/** The light on it, and the camera. */
export type RotorLook = {
  /** Which way the sunlight comes from, in the world */
  sunDirection: readonly [number, number, number];

  /** The sunlight's linear colour, and how bright it is */
  sunColor: readonly [number, number, number];
  sunIntensity: number;

  /** The sky's linear colour, and how bright it is */
  skyColor: readonly [number, number, number];
  skyIntensity: number;

  /** How long the camera's shutter is open, seconds. 1/60 by default */
  shutterSeconds: number;

  /** The blades' linear colour */
  bladeColor: readonly [number, number, number];
};

/** What of a rotor is drawn. */
export type RotorEffects = {
  /** The blades, blurred as the shutter sees them */
  blades: boolean;

  /** The tips' vortices, where they condense */
  tipVortices: boolean;

  /** The dust, sand, snow or spray it lifts */
  outwash: boolean;
};

/**
 * A utility helicopter's main rotor, a UH-60's.
 * @returns Fresh numbers
 * @internal
 */
export const defaultRotorGeometry = (): RotorGeometry => ({
  radiusMeters: 8.18,
  blades: 4,
  chordMeters: 0.53,
  rootMeters: 0.4,
  coningRadians: 0.05,
  twistRadians: 0.31,
  bladePitchRadians: 0.17,
  clockwise: false,
  massKilograms: 8000,
});

/**
 * Hovering, at the UH-60's 258 turns a minute.
 * @returns Fresh numbers
 * @internal
 */
export const defaultRotorFlight = (): RotorFlight => ({
  rotorSpeedRadiansPerSecond: 27,
  thrustNewtons: null,
  airspeedMetersPerSecond: 0,
  angleOfAttackRadians: 0,
  sideslipRadians: 0,
  loadFactor: 1,
});

/**
 * A standard, middling-humid day at sea level.
 * @returns Fresh numbers
 * @internal
 */
export const defaultRotorAir = (): RotorAir => ({
  altitudeMeters: 0,
  temperatureOffsetKelvin: 0,
  relativeHumidity: 0.6,
});

/**
 * Dry dust at the world's origin, in still air.
 * @returns Fresh numbers
 * @internal
 */
export const defaultRotorGround = (): RotorGround => ({
  groundY: 0,
  surface: "dust",
  windMetersPerSecond: [0, 0, 0],
});

/**
 * A bright day, as the other packages', and a shutter open for a frame.
 * @returns A fresh look
 * @internal
 */
export const defaultRotorLook = (): RotorLook => ({
  sunDirection: [0.4, 0.8, 0.3],
  sunColor: [1, 0.96, 0.9],
  sunIntensity: 3,
  skyColor: [0.55, 0.68, 0.9],
  skyIntensity: 1,
  shutterSeconds: 1 / 60,
  bladeColor: [0.03, 0.032, 0.035],
});

/** How finely the dust and the vortices are drawn. */
export type RotorQuality = {
  /** The most puffs of dust or spray in the air */
  puffs: number;

  /** Segments along each blade's vortex */
  vortexSegments: number;
};

/** Qualities, by name. `high` is the default. */
export const ROTOR_QUALITY = {
  low: { puffs: 256, vortexSegments: 48 },
  medium: { puffs: 512, vortexSegments: 96 },
  high: { puffs: 1024, vortexSegments: 160 },
  ultra: { puffs: 2048, vortexSegments: 256 },
} as const satisfies Record<string, RotorQuality>;

/** A quality preset's name. */
export type RotorQualityName = keyof typeof ROTOR_QUALITY;

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @example
 * ```tsx
 * import { resolveRotorQuality } from "@aeronautic/rotor";
 *
 * console.log(resolveRotorQuality("low").puffs); // 256
 * ```
 */
export const resolveRotorQuality = (
  quality?: RotorQualityName | Partial<RotorQuality>,
): RotorQuality =>
  typeof quality === "string"
    ? { ...ROTOR_QUALITY[quality] }
    : { ...ROTOR_QUALITY.high, ...quality };
