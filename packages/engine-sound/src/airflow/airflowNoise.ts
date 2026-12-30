import { AIRFLOW_VOICES, type AirflowSource } from "./airflowSources";

// How loud the wind is on an airframe, and how high
// See docs/design/engine-sound.md, "The wind on the airframe"

/** The threshold of hearing, squared, round a sphere of a metre */
const THRESHOLD = 4 * Math.PI * 2e-5 ** 2;

/** Slower than this the wind is not heard, and its pitch is nothing */
const LEAST_METERS_PER_SECOND = 1;

// How viscous air is, by Sutherland's law
const VISCOSITY = 1.458e-6;
const SUTHERLAND_KELVIN = 110.4;

/** How fast eddies cross an opening, over the wind */
const EDDY_SPEED = 0.57;

/** The air it flies in, and how fast. */
export type AirflowAir = {
  airspeedMetersPerSecond: number;
  densityKilogramsPerCubicMeter: number;
  soundMetersPerSecond: number;
  temperatureKelvin: number;
};

/**
 * The way to the listener from the aircraft, as cosines from its nose, its top
 * and its right or left side.
 */
export type AirflowDirection = {
  aheadCosine: number;
  upCosine: number;
  sideCosine: number;
};

/** The wind's noise, a level and a pitch for each of `AIRFLOW_VOICES`. */
export type AirflowNoise = {
  /** A metre away, over the threshold of hearing, as if it were a point */
  powers: Float64Array;

  /** Where each peaks, and for the howl what its tones are multiples of */
  hertz: Float64Array;
};

/**
 * Something for `airflowNoise` to write in.
 * @returns A new one
 * @example
 * ```tsx
 * import { createAirflowNoise } from "@aeronautic/engine-sound/physics";
 *
 * const noise = createAirflowNoise();
 * ```
 */
export const createAirflowNoise = (): AirflowNoise => ({
  powers: new Float64Array(AIRFLOW_VOICES.length),
  hertz: new Float64Array(AIRFLOW_VOICES.length),
});

/** What every source needs of the flight, worked out once a frame. */
const flow = {
  /** Up to 1: past it the formulas have no measurements */
  mach: 0,

  /** The Reynolds number of a metre, to the fifth root */
  viscous: 0,
};

/**
 * How strong a source is one way, over its own strength.
 * @hot
 */
const strengthTo = (
  { voice, amount, turnRadians }: AirflowSource,
  { aheadCosine, upCosine, sideCosine }: AirflowDirection,
): number => {
  const { mach, viscous } = flow;
  const fourth = mach * mach * mach * mach;
  const behind = Math.max(1 - aheadCosine, 1e-3);

  switch (voice) {
    case "edge": {
      const lean = Math.sin(turnRadians) ** 2;
      const facing =
        (1 - lean) * upCosine * upCosine + lean * sideCosine * sideCosine;

      return (amount * fourth * mach * 2 * facing) / (behind * viscous);
    }
    case "flaps": {
      const sine = Math.sin(turnRadians * amount);
      const cosine = Math.cos(turnRadians * amount);
      const facing = sine * aheadCosine - cosine * upCosine;

      return fourth * mach * mach * sine * sine * 3 * facing * facing;
    }
    case "wheels":
      return (
        amount *
        fourth *
        mach *
        mach *
        1.5 *
        Math.max(1 - aheadCosine * aheadCosine, 0)
      );
    case "leg":
      return amount * fourth * mach * mach * 3 * sideCosine * sideCosine;
    case "opening":
      return (amount * fourth * mach * mach * 2 * upCosine * upCosine) / behind;
    case "howl":
      return amount * fourth;
  }
};

/**
 * The pitch a source has, over what it has for each metre a second.
 * @hot
 */
const speedOf = (voice: AirflowSource["voice"], speed: number): number => {
  const { mach, viscous } = flow;

  if (voice === "edge") return speed * viscous;
  if (voice !== "howl") return speed;

  // An eddy's way back is a sound's, through the still air in the hole
  return speed / (mach / Math.sqrt(1 + 0.2 * mach * mach) + 1 / EDDY_SPEED);
};

/**
 * Work out the noise the wind makes on an airframe, by Fink's method as NASA's
 * ANOPP has it, and on its openings by NASA's CR-2714.
 * @param sources What the wind makes noise on, of `airflowSources`
 * @param air The air, and how fast it flies
 * @param direction The way to the listener
 * @param target What to write in
 * @returns `target`
 * @hot
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import {
 *   airflowNoise,
 *   airflowSources,
 *   createAirflowNoise,
 * } from "@aeronautic/engine-sound/physics";
 *
 * // An airliner's bogie, from right under it
 * const noise = airflowNoise(
 *   airflowSources([{ kind: "wheels", count: 4, diameterMeters: 1.1 }]),
 *   new Flight({ airspeedMetersPerSecond: 80 }).values,
 *   { aheadCosine: 0, upCosine: -1, sideCosine: 0 },
 *   createAirflowNoise(),
 * );
 *
 * console.log(noise.hertz[2]); // 218
 * ```
 */
export const airflowNoise = (
  sources: readonly AirflowSource[],
  air: AirflowAir,
  direction: AirflowDirection,
  target: AirflowNoise,
): AirflowNoise => {
  const { powers, hertz } = target;
  const speed = air.airspeedMetersPerSecond;
  const sound = air.soundMetersPerSecond;
  const density = air.densityKilogramsPerCubicMeter;
  const kelvin = air.temperatureKelvin;

  powers.fill(0);
  hertz.fill(0);

  if (!(speed > LEAST_METERS_PER_SECOND)) return target;

  const viscosity =
    (VISCOSITY * kelvin * Math.sqrt(kelvin)) / (kelvin + SUTHERLAND_KELVIN);
  const mach = Math.min(speed / sound, 1);

  flow.mach = mach;
  flow.viscous = ((speed * density) / viscosity) ** 0.2;

  // Louder ahead, as its eddies move towards what is there
  const approach = 1 - mach * direction.aheadCosine;
  const moving = approach * approach + 0.04 * mach * mach;
  const pressure = density * sound * sound;
  const loudness = (pressure * pressure) / (THRESHOLD * moving * moving);

  for (const source of sources) {
    if (!(source.amount > 0)) continue;

    const { place } = source;
    const power = loudness * source.strength * strengthTo(source, direction);

    powers[place] += power;
    hertz[place] += power * source.hertzPerSpeed * speedOf(source.voice, speed);
  }

  for (let voice = 0; voice < powers.length; voice++) {
    if (powers[voice] > 0) hertz[voice] /= powers[voice];
  }

  return target;
};
