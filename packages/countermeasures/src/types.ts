import { exposureEv100 } from "@aeronautic/core";
import type { Object3D, Vector3 } from "three";
import type { Chaff, ChaffName } from "./chaff";
import type { Flare, FlareName } from "./flare";

// The dials split the way the physics does
// See docs/design/countermeasures.md

/**
 * Where a dispenser is: a position in the component's frame, in metres, or
 * a node of the model, whose position is read every frame.
 */
export type DispenserMount = readonly [number, number, number] | Object3D;

/**
 * One dispenser.
 */
export type Dispenser = {
  /** Where its flares leave */
  at: DispenserMount;

  /**
   * Which way it throws them: in the component's frame for a position, in
   * the node's for a node. Down by default
   */
  direction?: readonly [number, number, number];
};

/**
 * One flare in the air, from when it leaves until it has burnt out. The object
 * is the flare's own for as long, and its numbers change every frame.
 */
export type BurningFlare = {
  /** Where it is in the world, metres */
  readonly position: Readonly<Vector3>;

  /** Its velocity through the air, world axes, m/s */
  readonly velocity: Readonly<Vector3>;

  /** How long since it left, seconds */
  readonly ageSeconds: number;

  /** Its flame's radius at the grain, metres: 0 before it is lit */
  readonly radiusMeters: number;

  /** Whether its grain burns yet: the igniter takes a moment to light it */
  readonly lit: boolean;
};

/**
 * What of the aircraft its wake is made by, which carries what it lets go.
 */
export type CountermeasuresAirframe = {
  /** In kilograms: with the load factor, the lift its wake carries. 0, none */
  massKilograms: number;

  /** Tip to tip, metres: the wake's two vortices trail π/4 of it apart */
  spanMeters: number;
};

/**
 * How the aircraft moves through the air.
 */
export type CountermeasuresFlight = {
  /** True airspeed, m/s */
  airspeedMetersPerSecond: number;

  /**
   * The angle between the aircraft's forward axis and the oncoming air,
   * radians, nose up positive
   */
  angleOfAttackRadians: number;

  /** How far the oncoming air comes from one side, radians, from the right */
  sideslipRadians: number;

  /** Lift over weight, in g: a hard pull leaves a stronger wake */
  loadFactor: number;
};

/**
 * The day.
 */
export type CountermeasuresAir = {
  /** Metres above sea level, through the International Standard Atmosphere */
  altitudeMeters: number;

  /** The meteorological range, metres: how far a black target is seen */
  visibilityMeters: number;

  /**
   * The air's turbulence, its dissipation rate ε, m²/s³: how fast it
   * spreads the smoke, and how soon it breaks up the wake
   */
  turbulenceSquareMetersPerCubicSecond: number;
};

/**
 * How the flares are seen.
 */
export type CountermeasuresLook = {
  /**
   * The scene's value for 1 cd/m². `exposureEv100` gives it from a camera's
   * exposure value
   */
  exposure: number;

  /** The observer's age, years: older eyes scatter more */
  ageYears: number;

  /** The observer's pigmentation: 0 very dark eyes, 0.5 brown, 1 blue */
  pigmentation: number;

  /**
   * Which way the sunlight comes from, in world space: towards the sun. It
   * and the sky light the smoke, as they do contrails'
   */
  sunDirection: readonly [number, number, number];

  /** The sun's colour, linear, and brightness, in the scene's light units */
  sunColor: readonly [number, number, number];
  sunIntensity: number;

  /** The sky's light, the same from every direction, as the sun's */
  skyColor: readonly [number, number, number];
  skyIntensity: number;
};

/**
 * The docs' fighter's two dispensers, measured off its model: where the
 * lower aft body turns up to its sides, ahead of the nozzles, throwing down.
 * @returns A new list
 * @internal
 */
export const defaultDispensers = (): Dispenser[] => [
  { at: [-1, -0.57, 5], direction: [0, -1, 0] },
  { at: [1, -0.57, 5], direction: [0, -1, 0] },
];

/**
 * The docs' fighter, as contrails has it: a heavy one with a combat load.
 * @returns A fresh airframe
 * @internal
 */
export const defaultCountermeasuresAirframe = (): CountermeasuresAirframe => ({
  massKilograms: 20_000,
  spanMeters: 14,
});

/**
 * Cruising at low level.
 * @returns A fresh flight
 * @internal
 */
export const defaultCountermeasuresFlight = (): CountermeasuresFlight => ({
  airspeedMetersPerSecond: 250,
  angleOfAttackRadians: 0,
  sideslipRadians: 0,
  loadFactor: 1,
});

/**
 * A clear day, a few thousand feet up: the 23 km of the clear sky's
 * standard visibility, and the turbulence of the top of the mixed layer,
 * 10⁻³ m²/s³: the free troposphere's is nearer 10⁻⁴, a convective
 * afternoon's near the ground 10⁻². An estimate of a typical day.
 * @returns A fresh air
 * @internal
 */
export const defaultCountermeasuresAir = (): CountermeasuresAir => ({
  altitudeMeters: 1_000,
  visibilityMeters: 23_000,
  turbulenceSquareMetersPerCubicSecond: 1e-3,
});

/**
 * Dusk, EV 8, where a flare's glare and the sky both show, seen by a young
 * brown-eyed observer. No sun or sky lights the smoke: only the flares,
 * as at night. Contrails' daylight is a sun of 3 and a sky of 1.
 * @returns A fresh look
 * @internal
 */
export const defaultCountermeasuresLook = (): CountermeasuresLook => ({
  exposure: exposureEv100(8),
  ageYears: 25,
  pigmentation: 0.5,
  sunDirection: [0.4, 0.8, 0.3],
  sunColor: [1, 0.96, 0.9],
  sunIntensity: 0,
  skyColor: [0.55, 0.68, 0.9],
  skyIntensity: 0,
});

/**
 * A flare by name, or as given.
 * @param flare The name, or the fields over the MJU-7's
 * @param flares The makes by name
 * @returns The make
 * @internal
 */
export const resolveFlare = (
  flare: FlareName | Partial<Flare> | undefined,
  flares: Record<FlareName, Flare>,
): Flare =>
  typeof flare === "string" ? flares[flare] : { ...flares.mju7, ...flare };

/**
 * A chaff payload by name, or as given.
 * @param chaff The name, or the fields over the RR-178's
 * @param payloads The payloads by name
 * @returns The payload
 * @internal
 */
export const resolveChaff = (
  chaff: ChaffName | Partial<Chaff> | undefined,
  payloads: Record<ChaffName, Chaff>,
): Chaff =>
  typeof chaff === "string" ? payloads[chaff] : { ...payloads.rr178, ...chaff };

/**
 * How many flares are drawn, and how many light the scene.
 */
export type CountermeasuresQuality = {
  /** The most burning at once; past it the oldest goes first */
  flares: number;

  /** The most puffs along each one's smoke. Fewer, and it is smoother */
  puffs: number;

  /** The most chaff clouds in the air at once, as the flares */
  chaff: number;

  /**
   * How many of the brightest light the scene, with three's point lights.
   * Each costs every lit pixel of the scene a light
   */
  lights: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const COUNTERMEASURES_QUALITY = {
  low: { flares: 16, puffs: 192, chaff: 16, lights: 0 },
  medium: { flares: 32, puffs: 256, chaff: 32, lights: 1 },
  high: { flares: 64, puffs: 384, chaff: 64, lights: 2 },
  ultra: { flares: 128, puffs: 512, chaff: 128, lights: 4 },
} as const satisfies Record<string, CountermeasuresQuality>;

/** A quality preset's name */
export type CountermeasuresQualityName = keyof typeof COUNTERMEASURES_QUALITY;

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @example
 * ```tsx
 * import { resolveCountermeasuresQuality } from "@aeronautic/countermeasures";
 *
 * resolveCountermeasuresQuality("low");
 * ```
 */
export const resolveCountermeasuresQuality = (
  quality?: CountermeasuresQualityName | Partial<CountermeasuresQuality>,
): CountermeasuresQuality =>
  typeof quality === "string"
    ? { ...COUNTERMEASURES_QUALITY[quality] }
    : { ...COUNTERMEASURES_QUALITY.high, ...quality };
