import type { ColorRepresentation } from "three";
// The dials split four ways, the way the physics does
// See docs/design/wing-vapor.md

/**
 * The aircraft, in metres and radians.
 *
 * In the airframe's own frame: it flies along `forward` (by default -Z, as
 * three's cameras look) with `up` up, and every station is measured from the
 * component's origin, usually the model's.
 */
export type VaporAirframe = {
  /** Tip to tip */
  spanMeters: number;

  /**
   * The wing's chord where its leading and trailing edges, carried inboard,
   * meet the centreline: the theoretical root of a trapezoidal planform
   */
  rootChordMeters: number;

  /** And at the tip */
  tipChordMeters: number;

  /**
   * How far the leading edge is swept back
   *
   * Past about 45 degrees the flow separates off it at any useful angle of
   * attack and rolls into a vortex lying over the wing: the vapour tubes over
   * a delta or a strake. And the more swept, the later that vortex bursts
   */
  leadingEdgeSweepRadians: number;

  /**
   * Where the leading edge meets the centreline, how far aft of the origin
   * Negative is ahead of it
   */
  apexMeters: number;

  /** How high the wing's mid-plane is above the origin, at the centreline */
  wingHeightMeters: number;

  /** The wing's dihedral; negative is anhedral */
  dihedralRadians: number;

  /** Thickness over chord: a fighter's is 4 to 6 per cent, an airliner's 10 */
  thickness: number;

  /**
   * How far out the wing leaves the body, from the centreline
   * The leading-edge vortex starts here, and there is no wing inboard of it
   */
  rootSpanMeters: number;

  /**
   * The fuselage, as a body of revolution of the same volume, for the vapour
   * cone. How far ahead of the origin the nose is, how long and how fat
   */
  noseMeters: number;
  fuselageLengthMeters: number;
  fuselageRadiusMeters: number;

  /** How high the fuselage's axis is above the origin */
  fuselageHeightMeters: number;

  /**
   * The mass, in kilograms. Only for the load factor the state reports and
   * for `angleOfAttackForLoad`: the vapour follows lift, not weight
   */
  massKilograms: number;

  /**
   * How sharp the leading edge is, 0 to 1
   *
   * A sharp edge sheds all of its suction as a vortex, which the Polhamus
   * analogy turns into lift and the vortex's strength. A round one holds the
   * flow attached far longer and sheds little. 1 for a chined fighter or a
   * delta, about 0.5 for a round-nosed wing at high angle of attack
   */
  leadingEdgeSharpness: number;

  /**
   * The tip vortex's core just behind the wing, as a share of the span
   *
   * Near the wing the core is a few per cent of the span and holds only part
   * of the circulation, the rest still rolling up. Together these set how
   * deep its pressure well is, and so whether it fogs
   */
  tipCoreRadius: number;

  /** How much of the wing's circulation that core holds, 0 to 1 */
  tipCoreShare: number;

  /**
   * The leading-edge vortex's core, as a share of the local semispan
   * The flow over a delta is conical, so the core grows with the distance
   * from the apex and its pressure stays the same all the way along
   */
  leadingEdgeCoreRadius: number;
};

/**
 * What the aircraft is doing.
 */
export type VaporFlight = {
  /** True airspeed, in metres per second */
  airspeedMetersPerSecond: number;

  /** The angle between the wing's chord plane and the oncoming air, in radians */
  angleOfAttackRadians: number;

  /**
   * How far the oncoming air comes from one side, in radians. Positive
   * blows from +z in the canonical frame, loading that wing. None by default
   */
  sideslipRadians?: number;

  /**
   * How fast it rolls about its flight path, in radians per second, +z wing
   * going down. Left out, `WingVapor` measures it from the attitude of
   * what it follows, frame by frame
   */
  rollRateRadiansPerSecond?: number;

  /**
   * Where the elevons and the flaps are, as `Flight` has them: stick aft and
   * stick right from -1 to 1, flaps from 0 to 1. They move the lift along the
   * wing of an aircraft whose flow was solved, and no other's
   */
  pitch?: number;
  roll?: number;
  flaps?: number;
};

/**
 * The day it flies on.
 */
export type VaporAir = {
  /** Metres above sea level, through the International Standard Atmosphere */
  altitudeMeters: number;

  /** How much warmer the day is than the standard one, in kelvin */
  temperatureOffsetKelvin: number;

  /**
   * Relative humidity, 0 to 1
   *
   * Everything comes down to this. The cooling a wing or a vortex makes is
   * tens of kelvin at most, so at 30 % on a warm day nothing fogs, and at
   * 95 % a gentle pull trails its tips
   */
  relativeHumidity: number;
};

/**
 * A colour: linear RGB as three numbers, or anything three's `Color` takes,
 * such as `"#ffeedd"`.
 */
export type VaporColor =
  | readonly [number, number, number]
  | ColorRepresentation;

/**
 * How it is lit, and how it is photographed.
 */
export type VaporLook = {
  /** Which way the sunlight travels from, in world space: towards the sun */
  sunDirection: readonly [number, number, number];

  /**
   * The sun's colour, as linear RGB or any three.js colour, and its
   * brightness, in the scene's light units
   */
  sunColor: VaporColor;
  sunIntensity: number;

  /** The sky's light, the same from every direction */
  skyColor: VaporColor;
  skyIntensity: number;

  /** A multiplier on the light the vapour scatters */
  exposure: number;

  /**
   * The droplets' effective radius, in metres
   *
   * Vapour that forms in a millisecond nucleates on everything at once and
   * makes many tiny droplets, around a micron. Smaller is denser for the same
   * water: the extinction goes as one over the radius
   */
  dropletRadiusMeters: number;

  /**
   * How unevenly moist the air is, as a share of its humidity
   * What breaks a vapour sheet into patches. Zero is perfectly even air
   */
  humiditySpread: number;

  /** How large the patches of moister air are, in metres */
  eddyMeters: number;

  /**
   * How long the shutter is open, in seconds
   *
   * The air goes past at the airspeed, so the patches streak along the flow
   * by exactly what it travels while the shutter is open: at 300 m/s and a
   * sixtieth, five metres. The streaks are what make the vapour read as fast
   */
  shutterSeconds: number;

  /**
   * How forward-scattering the droplets are, -1 to 1
   * A micron droplet throws most of the light forward: the silver of vapour
   * seen against the sun
   */
  anisotropy: number;
};

/**
 * Which phenomena to draw. Compiled in: changing it rebuilds the material.
 */
export type VaporEffects = {
  /** The tubes trailing from the wingtips, at high lift */
  tipVortices: boolean;

  /** The tubes over a swept wing at high angle of attack, and their bursting */
  leadingEdgeVortices: boolean;

  /**
   * The sheet over the wing's upper surface in a pull, and its hard aft edge
   * where a transonic shock stands on it
   */
  wingSheet: boolean;

  /** The bell round the whole aircraft near the speed of sound */
  cone: boolean;

  /**
   * Whether the vapour shades itself from the sun: what gives a thick cone
   * its volume. Three more looks at the field for every sample that fogs
   */
  selfShadow: boolean;
};

/**
 * A twin-engined, tailless delta fighter: the one in the docs.
 * @returns A fresh airframe, safe to mutate
 * @example
 * ```tsx
 * import { WingVapor, defaultVaporAirframe } from "@aeronautic/wing-vapor";
 *
 * new WingVapor({ ...defaultVaporAirframe(), spanMeters: 13 });
 * ```
 */
export const defaultVaporAirframe = (): VaporAirframe => ({
  // Measured off the docs' fighter.glb, whose origin is its centre of gravity
  spanMeters: 14,
  rootChordMeters: 9.2,
  tipChordMeters: 1.6,
  leadingEdgeSweepRadians: (55 * Math.PI) / 180,
  apexMeters: -5.66,
  wingHeightMeters: 0.08,
  dihedralRadians: (-3 * Math.PI) / 180,
  thickness: 0.06,
  rootSpanMeters: 1.6,

  noseMeters: 9.9,
  fuselageLengthMeters: 18.5,
  fuselageRadiusMeters: 1.4,
  fuselageHeightMeters: 0,

  // A heavy fighter with a combat load
  massKilograms: 20_000,

  // A chined, sharp edge
  leadingEdgeSharpness: 1,

  tipCoreRadius: 0.02,
  tipCoreShare: 0.35,
  leadingEdgeCoreRadius: 0.02,
});

/**
 * Fast and loaded: a 5 g pull just under the speed of sound.
 * @returns A fresh flight state
 * @example
 * ```tsx
 * import { WingVapor, defaultVaporFlight } from "@aeronautic/wing-vapor";
 *
 * new WingVapor({ ...defaultVaporFlight(), angleOfAttackRadians: 0.4 });
 * ```
 */
export const defaultVaporFlight = (): VaporFlight => ({
  airspeedMetersPerSecond: 300,
  angleOfAttackRadians: (8 * Math.PI) / 180,
  pitch: 0,
  roll: 0,
  flaps: 0,
});

/**
 * A humid summer day, low over the sea.
 * @returns A fresh air state
 * @example
 * ```tsx
 * import { WingVapor, defaultVaporAir } from "@aeronautic/wing-vapor";
 *
 * new WingVapor({ ...defaultVaporAir(), relativeHumidity: 0.9 });
 * ```
 */
export const defaultVaporAir = (): VaporAir => ({
  altitudeMeters: 300,
  temperatureOffsetKelvin: 5,
  relativeHumidity: 0.85,
});

/**
 * A bright day, filmed at thirty frames.
 * @returns A fresh look
 * @example
 * ```tsx
 * import { WingVapor, defaultVaporLook } from "@aeronautic/wing-vapor";
 *
 * new WingVapor({ ...defaultVaporLook(), exposure: 0.5 });
 * ```
 */
export const defaultVaporLook = (): VaporLook => ({
  sunDirection: [0.4, 0.8, 0.3],
  sunColor: [1, 0.96, 0.9],
  sunIntensity: 3,
  skyColor: [0.55, 0.68, 0.9],
  skyIntensity: 1,
  exposure: 1,
  dropletRadiusMeters: 1e-6,
  humiditySpread: 0.06,
  eddyMeters: 0.6,
  shutterSeconds: 1 / 60,
  anisotropy: 0.75,
});

/**
 * Every phenomenon on.
 * @returns Fresh flags
 * @example
 * ```tsx
 * import { WingVapor, defaultVaporEffects } from "@aeronautic/wing-vapor";
 *
 * new WingVapor({ ...defaultVaporEffects(), cone: false });
 * ```
 */
export const defaultVaporEffects = (): VaporEffects => ({
  tipVortices: true,
  leadingEdgeVortices: true,
  wingSheet: true,
  cone: true,
  selfShadow: true,
});

/**
 * What a frame may spend on the vapour.
 */
export type VaporQuality = {
  /** The most iterations one pixel's march may take */
  maxSteps: number;
};

/**
 * How much a frame may spend, by name. `high` is the default.
 */
export const VAPOR_QUALITY = {
  low: { maxSteps: 64 },
  medium: { maxSteps: 112 },
  high: { maxSteps: 160 },
  ultra: { maxSteps: 256 },
} as const satisfies Record<string, VaporQuality>;

/** A quality preset's name */
export type VaporQualityName = keyof typeof VAPOR_QUALITY;

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @example
 * ```tsx
 * import { resolveVaporQuality } from "@aeronautic/wing-vapor";
 *
 * resolveVaporQuality("low");
 * ```
 */
export const resolveVaporQuality = (
  quality?: VaporQualityName | Partial<VaporQuality>,
): VaporQuality =>
  typeof quality === "string"
    ? { ...VAPOR_QUALITY[quality] }
    : { ...VAPOR_QUALITY.high, ...quality };
