import type { Object3D } from "three";
import type { Lamp, LampName } from "./beam";
import type { Chromaticity } from "./color";
import { exposureEv100 } from "@aeronautic/core";
import type { Pulse } from "./flash";
import type { NavigationSide, NavigationStrength } from "./navigation";

// The dials split the way the lights do
// See docs/design/lights.md

/**
 * Where a light is: a position in the component's frame, in metres, or a
 * node of the model, whose position is read every frame.
 */
export type LightMount = readonly [number, number, number] | Object3D;

/** What every light has. */
export type LightOptions = {
  /** Where it is */
  at: LightMount;

  /** Whether it is switched on. It is by default */
  on?: boolean;

  /**
   * Whether it lights the scene as well as being seen: one of three's lights,
   * a cost on every lit material
   */
  illuminates?: boolean;
};

/**
 * A position light: red on the left wingtip, green on the right, white
 * astern.
 */
export type NavigationLightOptions = LightOptions &
  Partial<NavigationStrength> & {
    side: NavigationSide;

    /**
     * Its colour. A red LED's, a green one's or a filament's white by side;
     * `planckian(kelvin)` gives a white of another temperature
     */
    chromaticity?: Chromaticity;
  };

/**
 * An anti-collision light: a red beacon or a white strobe.
 */
export type AntiCollisionLightOptions = LightOptions & {
  /** Aviation red or white. Red by default */
  color?: "red" | "white";

  /** Its colour, exactly. A red LED's or a xenon arc's white, by `color` */
  chromaticity?: Chromaticity;

  /** Seconds into the cycle its flash begins, to stagger lights. 0 by default */
  phaseSeconds?: number;

  /**
   * Its effective intensity in the horizontal plane, candela: the rule's
   * least, 400, by default. Above and below it falls as the rule's minima do
   */
  effectiveCandelas?: number;

  /** Flashes a minute. The rule allows 40 to 100; 60 by default */
  flashesPerMinute?: number;

  /**
   * The flash's shape. A xenon flash tube's by default: its discharge dies
   * away with a time constant of about 0.2 ms
   */
  pulse?: Pulse;
};

/**
 * A landing or taxi light. On a node, it points along the node's -Z.
 */
export type LandingLightOptions = LightOptions & {
  /** The lamp: `"landing"` (the default), `"taxi"`, or its numbers */
  lamp?: LampName | Lamp;

  /**
   * Which way it points, in the frame of what it is on: the aircraft's, or
   * the node's. Forward, or the node's -Z, by default
   */
  direction?: readonly [number, number, number];

  /**
   * Whether it is on the landing gear, so lit only with the gear down, as a
   * gear-mounted lamp's interlock has it
   */
  onGear?: boolean;
};

/** A light once it is on the aircraft. */
export type MountedLight = {
  /** Its switch. Cheap to write at any time */
  on: boolean;

  /** Take it off */
  remove: () => void;
};

/**
 * The air between the lights and the eye.
 */
export type LightsAir = {
  /** Metres above sea level: the molecules thin with height */
  altitudeMeters: number;

  /**
   * The day's visibility, the meteorological range, metres: 23 km by
   * default, the clear day of the standard rural haze model. Lower, the
   * haze is thicker, a far light dimmer and redder and a beam brighter
   */
  visibilityMeters: number;
};

/**
 * How the lights are seen.
 */
export type LightsLook = {
  /**
   * The scene's value for one cd/m². `exposureEv100` gives it for a
   * camera's exposure value; by default EV100 3, a floodlit night
   */
  exposure: number;

  /** The observer's age, years: glare grows with it. 25 by default */
  ageYears: number;

  /**
   * The observer's eyes: 0 very dark, 0.5 brown, the most common and the
   * default, 1 blue or green
   */
  pigmentation: number;

  /**
   * How a flash is seen: `eye`, as its effective intensity for as long as
   * the eye adds it up, or `camera`, its light over each frame, a flash
   * tube's burst in one frame
   */
  perception: "eye" | "camera";
};

/**
 * A clear day at sea level.
 * @returns A fresh air state
 * @internal
 */
export const defaultLightsAir = (): LightsAir => ({
  altitudeMeters: 0,
  visibilityMeters: 23_000,
});

/**
 * A floodlit night, a young eye.
 * @returns A fresh look
 * @internal
 */
export const defaultLightsLook = (): LightsLook => ({
  exposure: exposureEv100(3),
  ageYears: 25,
  pigmentation: 0.5,
  perception: "eye",
});

/**
 * How finely the beams' light in the air is drawn.
 */
export type LightsQuality = {
  /** Samples along each ray through a beam */
  steps: number;
};

/**
 * Qualities, by name. `high` is the default.
 */
export const LIGHTS_QUALITY = {
  low: { steps: 8 },
  medium: { steps: 16 },
  high: { steps: 24 },
  ultra: { steps: 48 },
} as const satisfies Record<string, LightsQuality>;

/** A quality preset's name */
export type LightsQualityName = keyof typeof LIGHTS_QUALITY;

/**
 * A quality by name, or over the default.
 * @param quality A preset's name, or the fields to change
 * @returns The quality
 * @example
 * ```tsx
 * import { resolveLightsQuality } from "@aeronautic/lights";
 *
 * resolveLightsQuality("low");
 * ```
 */
export const resolveLightsQuality = (
  quality?: LightsQualityName | Partial<LightsQuality>,
): LightsQuality =>
  typeof quality === "string"
    ? { ...LIGHTS_QUALITY[quality] }
    : { ...LIGHTS_QUALITY.high, ...quality };
