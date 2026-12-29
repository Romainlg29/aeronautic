import { pickSettings } from "@aeronautic/core";
import { Color, type ColorRepresentation } from "three";
import { propellantParams, type Propellant } from "./propellant";
import {
  defaultAfterburnerParams,
  defaultAfterburnerProfile,
  defaultAfterburnerQuality,
  type AfterburnerParams,
  type AfterburnerProfile,
  type AfterburnerQuality,
} from "./types";

// Presets, and turning partial input into the complete dials the batch draws
// See docs/design/afterburner.md

const COLOR_KEYS = ["bandColor"] as const;

type ColorKey = (typeof COLOR_KEYS)[number];

/**
 * An engine, every field optional and the colour in any form three takes.
 */
export type AfterburnerSettings = Partial<
  Omit<AfterburnerParams, ColorKey> & Record<ColorKey, ColorRepresentation>
> & {
  /**
   * What a rocket burns, and how rich: sets its soot, what burns in the air
   * and, against the preset's own mix, its temperatures. Any of those given
   * here as well wins over what the mix would make of it
   */
  propellant?: Propellant;
};

/**
 * A named engine: what it burns, and the camera it is best seen through.
 */
export type AfterburnerPreset = {
  /** What the engine burns at the params given, for a new mix to scale from */
  propellant?: Propellant;

  params: AfterburnerSettings;
  profile: Partial<AfterburnerProfile>;
};

// What a fighter's burner shares: the flame is drawn to where it stops glowing
// yellow-orange, not to where the gas stops glowing at all, which is the cone
// a pilot or a camera sees and not the long dull tail behind it
const JET_PROFILE: Partial<AfterburnerProfile> = {
  visibleTemperatureKelvin: 900,
};

// What a rocket shares, against a jet
// See docs/design/afterburner.md
const ROCKET_PROFILE: Partial<AfterburnerProfile> = {
  burnerThreshold: 0,
  idlePressure: 0.45,
  maxLengthD: 45,
};

// Every value below is a real engine's, or as near as the open literature has
// it. Only the exposure is tuned, as for a photograph of each

/**
 * The engines the library ships with.
 */
export const AFTERBURNER_PRESETS = {
  // A fighter at full reheat on a still night: a large military turbofan,
  // a little underexpanded, with a countable train of diamonds in a clean,
  // translucent barrel, and almost no turbulence to break it up
  afterburner: {
    params: {
      turbulence: 0.12,
      meander: 0.02,
    },
    profile: { ...JET_PROFILE, shockRelaxation: 3.2 },
  },

  // The same burner as it really is: the mixing layer fully turbulent, the
  // tail breaking up into the air behind it
  "afterburner-turbulent": {
    params: {},
    profile: JET_PROFILE,
  },

  // RP-1 and liquid oxygen, a gas-generator first stage at sea level
  // See docs/design/afterburner.md
  "rocket-kerolox": {
    propellant: { fuel: "kerosene", mixtureRatio: 2.36 },
    params: {
      nozzleRadiusMeters: 0.46,
      exitMach: 3.3,
      pressureRatio: 0.75,
      exitTemperatureKelvin: 1750,
      dryTemperatureKelvin: 1750,
      gamma: 1.22,
      molarMassGramsPerMole: 22.5,
      sootPerMeter: 2.2,
      sootSurvival: 0.6,
      particlesPerMeter: 0,
      particleAlbedo: 0,
      afterburningKelvin: 950,
      bandColor: "#6d78ff",
      bandStrength: 0.04,
      turbulence: 1,
      meander: 0.18,
      refractionMeters: 0.08,
    },
    profile: { ...ROCKET_PROFILE, exposure: 1.2 },
  },

  // Hydrogen and liquid oxygen, a staged-combustion main engine at sea level
  // See docs/design/afterburner.md
  "rocket-hydrolox": {
    propellant: { fuel: "hydrogen", mixtureRatio: 6 },
    params: {
      nozzleRadiusMeters: 1.15,
      exitMach: 4.4,
      pressureRatio: 0.35,
      exitTemperatureKelvin: 1350,
      dryTemperatureKelvin: 1350,
      gamma: 1.2,
      molarMassGramsPerMole: 13.5,
      sootPerMeter: 0,
      sootSurvival: 0,
      particlesPerMeter: 0,
      particleAlbedo: 0,
      afterburningKelvin: 700,
      bandColor: "#b89cff",
      bandStrength: 0.9,
      turbulence: 0.5,
      meander: 0.04,
      refractionMeters: 0.3,
    },
    profile: { ...ROCKET_PROFILE, exposure: 8 },
  },

  // Methane and liquid oxygen, a full-flow staged-combustion engine at sea level
  // See docs/design/afterburner.md
  "rocket-methalox": {
    propellant: { fuel: "methane", mixtureRatio: 3.6 },
    params: {
      nozzleRadiusMeters: 0.65,
      exitMach: 3.6,
      pressureRatio: 0.85,
      exitTemperatureKelvin: 1700,
      dryTemperatureKelvin: 1700,
      gamma: 1.2,
      molarMassGramsPerMole: 21,
      sootPerMeter: 0.12,
      sootSurvival: 0.15,
      particlesPerMeter: 0,
      particleAlbedo: 0,
      afterburningKelvin: 500,
      bandColor: "#7a5cff",
      bandStrength: 1.6,
      turbulence: 0.6,
      meander: 0.06,
      refractionMeters: 0.12,
    },
    profile: { ...ROCKET_PROFILE, exposure: 1.5 },
  },

  // A solid rocket booster, ammonium perchlorate with aluminium
  // See docs/design/afterburner.md
  "solid-booster": {
    params: {
      nozzleRadiusMeters: 1.9,
      exitMach: 3,
      pressureRatio: 0.9,
      exitTemperatureKelvin: 2300,
      dryTemperatureKelvin: 2300,
      gamma: 1.18,
      molarMassGramsPerMole: 28,
      sootPerMeter: 0,
      sootSurvival: 0,
      particlesPerMeter: 2.5,
      particleAlbedo: 0.92,
      afterburningKelvin: 350,
      bandColor: "#ffcf8a",
      bandStrength: 0.1,
      turbulence: 1.15,
      meander: 0.22,
      refractionMeters: 0.12,
    },
    profile: {
      ...ROCKET_PROFILE,
      exposure: 0.35,
      skyLight: 0.02,
      sunLight: 1.5,
    },
  },

  // Nothing flying: an argon arcjet out of a lab, hot enough to ionise, glowing
  // in its own line spectrum. Strongly underexpanded, so the shock train is
  // crisp and long, and laminar all the way
  plasma: {
    params: {
      exitMach: 2,
      pressureRatio: 1.8,
      exitTemperatureKelvin: 3200,
      dryTemperatureKelvin: 1400,
      gamma: 1.67,
      molarMassGramsPerMole: 39.9,
      sootPerMeter: 0,
      sootSurvival: 0,
      particlesPerMeter: 0,
      particleAlbedo: 0,
      afterburningKelvin: 0,
      bandColor: "#4ee2ff",
      bandStrength: 2.5,
      turbulence: 0.05,
      meander: 0.01,
      refractionMeters: 0.03,
    },
    profile: { burnerThreshold: 0.2, exposure: 2, activationKelvin: 9000 },
  },
} satisfies Record<string, AfterburnerPreset>;

/**
 * The name of one of the shipped presets.
 */
export type AfterburnerPresetName = keyof typeof AFTERBURNER_PRESETS;

// The params set by the size of the engine, which scale with its nozzle
// Everything else is the gas, which is no different in a bigger engine
const METRIC_KEYS = ["refractionMeters"] as const;

/**
 * Look a preset up, by name or as given.
 * @param preset A preset's name, a preset, or nothing for the default look
 * @returns The preset
 * @example
 * ```tsx
 * import { getAfterburnerPreset } from "@aeronautic/afterburner";
 *
 * const { params } = getAfterburnerPreset("afterburner");
 *
 * console.log(params);
 * ```
 */
export const getAfterburnerPreset = (
  preset: AfterburnerPresetName | AfterburnerPreset | undefined,
): AfterburnerPreset =>
  preset === undefined
    ? AFTERBURNER_PRESETS["afterburner-turbulent"]
    : typeof preset === "string"
      ? AFTERBURNER_PRESETS[preset]
      : preset;

/** Every setting a nozzle has, for telling them from its other props. @internal */
export const AFTERBURNER_SETTINGS: AfterburnerSettings = {
  ...defaultAfterburnerParams(),
  propellant: undefined,
};

/**
 * A nozzle's settings among its options, or a component's props.
 * @param given The options
 * @returns A new object with the ones given
 * @internal
 */
export const pickAfterburnerSettings = (
  given: AfterburnerSettings,
): AfterburnerSettings =>
  pickSettings<AfterburnerSettings>(AFTERBURNER_SETTINGS, given);

/**
 * Fill a partial set of params in, over a preset and the defaults.
 *
 * A `nozzleRadiusMeters` different from the preset's scales every length the
 * preset set with it, unless that length is given explicitly too.
 * @param input What to override
 * @param preset Which look to start from
 * @returns A complete set, with its own colour objects
 * @example
 * ```tsx
 * import { resolveAfterburnerParams } from "@aeronautic/afterburner";
 *
 * const params = resolveAfterburnerParams({ exitMach: 1.8 }, "afterburner");
 *
 * console.log(params.exitTemperatureKelvin);
 * ```
 */
export const resolveAfterburnerParams = (
  input?: AfterburnerSettings,
  preset?: AfterburnerPresetName | AfterburnerPreset,
): AfterburnerParams => {
  const params = defaultAfterburnerParams();

  const look = getAfterburnerPreset(preset);

  assignParams(params, look.params);

  const baseRadius = params.nozzleRadiusMeters;

  if (input === undefined) {
    return params;
  }

  // The mix first, so anything given outright is written over what it made
  const { propellant, ...rest } = input;

  if (propellant !== undefined) {
    Object.assign(
      params,
      propellantParams(
        propellant,
        look.propellant && {
          params: { ...params },
          propellant: look.propellant,
        },
      ),
    );
  }

  assignParams(params, rest);

  if (
    input.nozzleRadiusMeters !== undefined &&
    baseRadius > 0 &&
    input.nozzleRadiusMeters !== baseRadius
  ) {
    const scale = input.nozzleRadiusMeters / baseRadius;

    for (const key of METRIC_KEYS) {
      if (input[key] === undefined) {
        params[key] *= scale;
      }
    }
  }

  return params;
};

/**
 * Write a partial set of params over a complete one.
 * @param params The complete set, written in place
 * @param input What to write
 */
const assignParams = (
  params: AfterburnerParams,
  input: AfterburnerSettings,
) => {
  for (const key of Object.keys(input) as (keyof AfterburnerSettings)[]) {
    const value = input[key];

    if (value === undefined) {
      continue;
    }

    if ((COLOR_KEYS as readonly string[]).includes(key)) {
      params[key as ColorKey] = new Color(value as ColorRepresentation);
    } else {
      (params as Record<string, unknown>)[key] = value;
    }
  }
};

/**
 * Fill a partial profile in, over a preset and the defaults.
 * @param input What to override
 * @param preset Which look to start from
 * @returns A complete profile
 * @example
 * ```tsx
 * import { resolveAfterburnerProfile, AfterburnerBatch } from "@aeronautic/afterburner";
 *
 * const profile = resolveAfterburnerProfile({ altitudeMeters: 12_000 });
 *
 * new AfterburnerBatch(profile);
 * ```
 */
export const resolveAfterburnerProfile = (
  input?: Partial<AfterburnerProfile>,
  preset?: AfterburnerPresetName | AfterburnerPreset,
): AfterburnerProfile => {
  const profile = {
    ...defaultAfterburnerProfile(),
    ...getAfterburnerPreset(preset).profile,
  };

  if (input !== undefined) {
    for (const key of Object.keys(input) as (keyof AfterburnerProfile)[]) {
      const value = input[key];

      if (value !== undefined) {
        (profile as Record<string, unknown>)[key] = value;
      }
    }
  }

  return profile;
};

/**
 * How much a frame may spend, by name.
 */
export const AFTERBURNER_QUALITY = {
  // A phone, or a sky full of distant plumes
  low: { nearSteps: 32, midSteps: 12, turbulenceOctaves: 1, lights: 0 },
  medium: { nearSteps: 48, midSteps: 16, turbulenceOctaves: 2, lights: 1 },
  high: defaultAfterburnerQuality(),

  // For a still frame
  ultra: { nearSteps: 112, midSteps: 40, turbulenceOctaves: 3, lights: 2 },
} satisfies Record<string, AfterburnerQuality>;

/**
 * A quality setting, by name or in part.
 */
export type AfterburnerQualityInput =
  | keyof typeof AFTERBURNER_QUALITY
  | Partial<AfterburnerQuality>;

/**
 * Fill a quality setting in.
 * @param input A name, or what to override over `high`
 * @returns A complete quality, the step counts whole and in range
 * @example
 * ```tsx
 * import { resolveAfterburnerQuality } from "@aeronautic/afterburner";
 *
 * const quality = resolveAfterburnerQuality("low");
 *
 * console.log(quality.nearSteps);
 * ```
 */
export const resolveAfterburnerQuality = (
  input?: AfterburnerQualityInput,
): AfterburnerQuality => {
  const quality =
    typeof input === "string"
      ? { ...AFTERBURNER_QUALITY[input] }
      : { ...defaultAfterburnerQuality(), ...input };

  const near = Math.max(1, Math.round(quality.nearSteps));

  return {
    nearSteps: near,
    midSteps: Math.max(1, Math.min(near, Math.round(quality.midSteps))),
    turbulenceOctaves: Math.max(
      1,
      Math.min(3, Math.round(quality.turbulenceOctaves)),
    ),
    lights: Math.max(0, Math.round(quality.lights)),
  };
};
