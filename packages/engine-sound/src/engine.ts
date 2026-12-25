import { pickSettings } from "@aeronautic/core";

// What an engine is, as far as its sound goes
// See docs/design/engine-sound.md

/**
 * One engine: its nozzle and the gas leaving it, named as the afterburner's
 * params are, so its presets can be spread in; and its fan.
 */
export type EngineSoundParams = {
  /** The nozzle exit's radius at full power, in metres */
  nozzleRadiusMeters: number;

  /** The Mach number the nozzle is built to, at its exit plane */
  exitMach: number;

  /**
   * Exit pressure over ambient, at full power, standing still at sea level.
   * The further from one, the louder the shocks in the jet
   */
  pressureRatio: number;

  /** The gas's static temperature at the exit at full power, in kelvin */
  exitTemperatureKelvin: number;

  /** And at military power, with the burner out. A rocket's is the same */
  dryTemperatureKelvin: number;

  /** The exhaust's ratio of specific heats */
  gamma: number;

  /** The exhaust's mean molar mass, in grams per mole. Air is 29 */
  molarMassGramsPerMole: number;

  /**
   * Blades on the fan's first stage: they set the pitch of its whine. None is
   * a rocket, which breathes no air
   */
  fanBlades: number;

  /** How many stages share the fan's work */
  fanStages: number;

  /** Across the fan's tips, in metres */
  fanDiameterMeters: number;

  /** How fast the fan turns at full power */
  fanRevolutionsPerMinute: number;
};

const FIGHTER: EngineSoundParams = {
  nozzleRadiusMeters: 0.4,
  exitMach: 1.45,
  pressureRatio: 1.35,
  exitTemperatureKelvin: 1700,
  dryTemperatureKelvin: 1000,
  gamma: 1.3,
  molarMassGramsPerMole: 28.8,
  fanBlades: 28,
  fanStages: 3,
  fanDiameterMeters: 1,
  fanRevolutionsPerMinute: 8500,
};

/**
 * The engines the library ships with: a fighter's turbofan with reheat, a
 * narrow-body airliner's high-bypass turbofan, and a kerosene rocket.
 */
export const ENGINE_SOUND_PRESETS = {
  fighter: FIGHTER,

  // The fan's stream and the core's as one, of the same thrust and airflow
  airliner: {
    nozzleRadiusMeters: 0.62,
    exitMach: 0.85,
    pressureRatio: 1,
    exitTemperatureKelvin: 320,
    dryTemperatureKelvin: 320,
    gamma: 1.4,
    molarMassGramsPerMole: 28.9,
    fanBlades: 24,
    fanStages: 1,
    fanDiameterMeters: 1.55,
    fanRevolutionsPerMinute: 5000,
  },

  rocket: {
    nozzleRadiusMeters: 0.46,
    exitMach: 3.3,
    pressureRatio: 0.75,
    exitTemperatureKelvin: 1750,
    dryTemperatureKelvin: 1750,
    gamma: 1.22,
    molarMassGramsPerMole: 22.5,
    fanBlades: 0,
    fanStages: 0,
    fanDiameterMeters: 0,
    fanRevolutionsPerMinute: 0,
  },
} satisfies Record<string, EngineSoundParams>;

/** The name of one of the engines the library ships with. */
export type EngineSoundPresetName = keyof typeof ENGINE_SOUND_PRESETS;

/**
 * An engine in full, from a preset and what differs from it.
 * @param given What differs. Fields that are not the engine's are left out
 * @param preset Which engine to start from, `fighter` by default
 * @returns A new object
 * @example
 * ```tsx
 * import { resolveEngineSound } from "@aeronautic/engine-sound";
 *
 * const small = resolveEngineSound({ nozzleRadiusMeters: 0.3 }, "fighter");
 *
 * console.log(small.fanBlades); // 28
 * ```
 */
export const resolveEngineSound = (
  given: Partial<EngineSoundParams> = {},
  preset: EngineSoundPresetName = "fighter",
): EngineSoundParams => {
  const start = ENGINE_SOUND_PRESETS[preset];
  const asked = pickSettings(start, given);

  for (const key of Object.keys(asked) as (keyof EngineSoundParams)[]) {
    if (asked[key] === undefined) delete asked[key];
  }

  return { ...start, ...asked };
};
