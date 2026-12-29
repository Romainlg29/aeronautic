import { STANDARD_GRAVITY } from "@aeronautic/core";
import { bandRadiance, blackbodyLuminance } from "./graybody";

// A decoy flare: a grain of magnesium, Teflon and Viton (MTV) that burns as
// hot as a jet's exhaust and many times as bright, thrown from the aircraft
// See docs/design/countermeasures.md, "The flare's grain and its light"

/** Standard gravity, m/s² */

/**
 * A flare's make: its grain, its composition and how it is thrown.
 */
export type Flare = {
  /**
   * The grain's cross-section, the two short sides, metres. Its length
   * follows from its mass and density
   */
  crossSectionMeters: readonly [number, number];

  /** The composition's mass, kilograms */
  massKilograms: number;

  /** The grain's density, kg/m³ */
  densityKilogramsPerCubicMeter: number;

  /** How fast each burning face recedes, m/s */
  burnRateMetersPerSecond: number;

  /**
   * The energy it radiates in its band, per kilogram burnt, per steradian:
   * its intensity's integral over the burn, over its mass. J/(kg sr)
   */
  bandEnergyJoulesPerKilogramSteradian: number;

  /** The band that is measured in, metres: short end, long end */
  bandMeters: readonly [number, number];

  /** The flame's temperature, kelvin */
  temperatureKelvin: number;

  /** The flame's emissivity, as a graybody */
  emissivity: number;

  /** The tumbling grain's drag coefficient, on its mean projected area */
  dragCoefficient: number;

  /** How fast the cartridge throws it from the dispenser, m/s */
  ejectionMetersPerSecond: number;

  /**
   * The speed through the air that halves the flame's light at the grain,
   * m/s: the airstream sweeps its hot products away before they radiate.
   * An estimate, as is the next two: no measured curve is published openly
   */
  halfLightMetersPerSecond: number;

  /**
   * How long the swept products glow, seconds: the e-folding time of the
   * light along the trail they leave
   */
  glowTimeSeconds: number;

  /**
   * How long the fire takes to spread over the grain, and how long before its
   * end the flame dies down, seconds. Estimates, both
   */
  riseSeconds: number;
  fadeSeconds: number;

  /** The share of the light swept off the grain that the trail still gives */
  trailShare: number;

  /**
   * How the burn rate follows the pressure, r ∝ pⁿ: the rate given is at
   * sea level's
   */
  pressureExponent: number;

  /** How long after it leaves the grain lights, seconds. An estimate */
  ignitionDelaySeconds: number;

  /** The smoke it leaves, per kilogram burnt: its oxides and carbon, kg/kg */
  smokeYield: number;

  /** The smoke's extinction per kilogram, m²/kg. An estimate */
  smokeExtinctionSquareMetersPerKilogram: number;

  /** The share of what the smoke stops that it scatters. An estimate */
  smokeAlbedo: number;

  /**
   * The smoke's scattering asymmetry, Henyey and Greenstein's g: how much
   * it sends on forward. An estimate
   */
  smokeAsymmetry: number;
};

/**
 * Sea level's pressure, Pa
 */
export const SEA_LEVEL_PASCALS = 101_325;

/**
 * Sea level's density, kg/m³
 */
export const SEA_LEVEL_DENSITY = 1.225;

/**
 * MTV1, the baseline magnesium/Teflon/Viton composition, by mass.
 */
export const MTV_FRACTIONS = { magnesium: 0.5, teflon: 0.45, viton: 0.05 };

/**
 * The ingredients' densities, kg/m³, as Debnath et al. give them.
 */
export const MTV_DENSITIES = { magnesium: 1740, teflon: 2140, viton: 1850 };

/**
 * A mixture's theoretical density: the mass over the sum of each
 * ingredient's volume.
 * @param fractions Each ingredient's share of the mass
 * @param densities Each one's density, kg/m³
 * @returns kg/m³
 * @example
 * ```tsx
 * import { mixtureDensity, MTV_FRACTIONS, MTV_DENSITIES } from "@aeronautic/countermeasures/physics";
 *
 * const result = mixtureDensity(MTV_FRACTIONS, MTV_DENSITIES);
 *
 * console.log(result);
 * ```
 */
export const mixtureDensity = <Key extends string>(
  fractions: Record<Key, number>,
  densities: Record<Key, number>,
): number => {
  let volume = 0;
  let mass = 0;

  for (const key of Object.keys(fractions) as Key[]) {
    mass += fractions[key];
    volume += fractions[key] / densities[key];
  }

  return mass / volume;
};

/**
 * Flares, by name.
 */
export const FLARE = {
  /**
   * An MJU-7A/B class flare, the 1 × 2 × 8 inch cartridge most western fighters
   * carry, as Chemring's drop-in CM 218 is published: 253 g of MTV, burning as
   * Debnath et al.'s baseline MTV1 (CEJEM 22(2), 2025)
   *
   * The igniter's delay and the smoke's optics are estimates
   */
  mju7: {
    crossSectionMeters: [0.0226, 0.0498],
    massKilograms: 0.253,
    densityKilogramsPerCubicMeter: mixtureDensity(MTV_FRACTIONS, MTV_DENSITIES),
    burnRateMetersPerSecond: 3.86e-3,
    bandEnergyJoulesPerKilogramSteradian: 179e3,
    bandMeters: [1.8e-6, 2.6e-6],
    temperatureKelvin: 2100,
    emissivity: 0.95,
    dragCoefficient: 1.05,
    ejectionMetersPerSecond: 30.3,
    halfLightMetersPerSecond: 150,
    glowTimeSeconds: 0.0175,
    riseSeconds: 0.08,
    fadeSeconds: 0.5,
    trailShare: 0.5,
    pressureExponent: 0.094,
    ignitionDelaySeconds: 0.1,
    smokeYield: 1.13,
    smokeExtinctionSquareMetersPerKilogram: 2_000,
    smokeAlbedo: 0.8,
    smokeAsymmetry: 0.6,
  },
} as const satisfies Record<string, Flare>;

/** A flare's name */
export type FlareName = keyof typeof FLARE;

/**
 * The grain, part burnt.
 */
export type Grain = {
  /** Its three sides, metres */
  sides: [number, number, number];

  /** What is left of it, kilograms */
  massKilograms: number;

  /** Its burning surface, m² */
  surfaceSquareMeters: number;
};

/**
 * The grain's length: its mass over its density and cross-section.
 * @param flare The flare
 * @returns Metres
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { grainLength } from "@aeronautic/countermeasures/physics";
 *
 * const result = grainLength(FLARE.mju7);
 *
 * console.log(result);
 * ```
 */
export const grainLength = (flare: Flare): number =>
  flare.massKilograms /
  (flare.densityKilogramsPerCubicMeter *
    flare.crossSectionMeters[0] *
    flare.crossSectionMeters[1]);

/**
 * How long the flare burns: until its thinnest side is gone.
 * @param flare The flare
 * @returns Seconds
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { burnTime } from "@aeronautic/countermeasures/physics";
 *
 * const result = burnTime(FLARE.mju7);
 *
 * console.log(result);
 * ```
 */
export const burnTime = (flare: Flare): number =>
  Math.min(
    flare.crossSectionMeters[0],
    flare.crossSectionMeters[1],
    grainLength(flare),
  ) /
  (2 * flare.burnRateMetersPerSecond);

const emptyGrain = (): Grain => ({
  sides: [0, 0, 0],
  massKilograms: 0,
  surfaceSquareMeters: 0,
});

/**
 * The grain after burning a while.
 * @param flare The flare
 * @param ageSeconds How long it has burnt, seconds
 * @param target Where to write it
 * @returns target
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { grainAt } from "@aeronautic/countermeasures/physics";
 *
 * const result = grainAt(FLARE.mju7, 1.5);
 *
 * console.log(result);
 * ```
 */
export const grainAt = (
  flare: Flare,
  ageSeconds: number,
  target: Grain = emptyGrain(),
): Grain => {
  const burnt = 2 * flare.burnRateMetersPerSecond * Math.max(ageSeconds, 0);
  const lengthLeft = Math.max(flare.crossSectionMeters[0] - burnt, 0);
  const width = Math.max(flare.crossSectionMeters[1] - burnt, 0);
  const height = Math.max(grainLength(flare) - burnt, 0);
  const left = lengthLeft > 0 && width > 0 && height > 0;

  target.sides[0] = lengthLeft;
  target.sides[1] = width;
  target.sides[2] = height;
  target.massKilograms = left
    ? flare.densityKilogramsPerCubicMeter * lengthLeft * width * height
    : 0;
  target.surfaceSquareMeters = left
    ? 2 * (lengthLeft * width + width * height + height * lengthLeft)
    : 0;

  return target;
};

/**
 * How much of the grain burns a second.
 * @param flare The flare
 * @param grain The grain now
 * @returns kg/s
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { massRate, grainAt } from "@aeronautic/countermeasures/physics";
 *
 * const result = massRate(FLARE.mju7, grainAt(FLARE.mju7, 1));
 *
 * console.log(result);
 * ```
 */
export const massRate = (flare: Flare, grain: Grain): number =>
  flare.densityKilogramsPerCubicMeter *
  flare.burnRateMetersPerSecond *
  grain.surfaceSquareMeters;

/**
 * Its intensity in the band it is measured in.
 * @param flare The flare
 * @param grain The grain now
 * @returns W/sr
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { bandIntensity, grainAt } from "@aeronautic/countermeasures/physics";
 *
 * const result = bandIntensity(FLARE.mju7, grainAt(FLARE.mju7, 1));
 *
 * console.log(result);
 * ```
 */
export const bandIntensity = (flare: Flare, grain: Grain): number =>
  massRate(flare, grain) * flare.bandEnergyJoulesPerKilogramSteradian;

/**
 * What the flame gives the eye for each W/sr it gives the band: its
 * luminance over its radiance there, the emissivity cancelling.
 * @param flare The flare
 * @returns cd per W/sr
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { luminousPerBand } from "@aeronautic/countermeasures/physics";
 *
 * const result = luminousPerBand(FLARE.mju7);
 *
 * console.log(result);
 * ```
 */
export const luminousPerBand = (flare: Flare): number =>
  blackbodyLuminance(flare.temperatureKelvin) /
  bandRadiance(
    flare.bandMeters[0],
    flare.bandMeters[1],
    flare.temperatureKelvin,
  );

/**
 * The share of the flame's light that stays at the grain at a speed through
 * the air: 1 / (1 + v / v½), as the airstream carries the products off. v½ is
 * an estimate, sea level's, and grows as the air thins
 * @param flare The flare
 * @param speedMetersPerSecond Its speed through the air
 * @param densityKilogramsPerCubicMeter The air's density: sea level's by default
 * @returns From 1 down
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { airstreamShare } from "@aeronautic/countermeasures/physics";
 *
 * const result = airstreamShare(FLARE.mju7, 250);
 *
 * console.log(result);
 * ```
 */
export const airstreamShare = (
  flare: Flare,
  speedMetersPerSecond: number,
  densityKilogramsPerCubicMeter = SEA_LEVEL_DENSITY,
): number =>
  1 /
  (1 +
    (Math.max(speedMetersPerSecond, 0) * densityKilogramsPerCubicMeter) /
      (flare.halfLightMetersPerSecond * SEA_LEVEL_DENSITY));

/**
 * The flame, as the eye sees it.
 */
export type FlareLight = {
  /** Its luminous intensity at the grain, candela */
  intensityCandelas: number;

  /** The luminous intensity of the trail it leaves, all of it, candela */
  trailCandelas: number;

  /**
   * Its radius, metres: a sphere's whose disc at its radiance gives the
   * band's intensity
   */
  radiusMeters: number;
};

/**
 * The flame's radiance in the band it is measured in: its size follows from
 * it. The make's alone, whatever is left of the grain.
 * @param flare The flare
 * @returns W/(m² sr)
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { flameRadiance } from "@aeronautic/countermeasures/physics";
 *
 * const result = flameRadiance(FLARE.mju7);
 *
 * console.log(result);
 * ```
 */
export const flameRadiance = (flare: Flare): number =>
  flare.emissivity *
  bandRadiance(
    flare.bandMeters[0],
    flare.bandMeters[1],
    flare.temperatureKelvin,
  );

/**
 * How the air flows past a flare.
 * @internal
 */
export type FlareAirstream = {
  /** Its speed through the air. Still, as tested, by default */
  speedMetersPerSecond?: number;

  /** The air's density. Sea level's by default */
  densityKilogramsPerCubicMeter?: number;
};

/**
 * What a flare's make comes to whatever is left of its grain: worked out
 * once and handed back to `flareLight`, a frame's flares cost little.
 * @internal
 */
export type FlareMake = {
  /** `luminousPerBand(flare)` */
  luminousPerBand: number;

  /** `flameRadiance(flare)` */
  radiance: number;

  /** Where to write the flame. A new one by default */
  target?: FlareLight;
};

const STILL: FlareAirstream = {};

/**
 * The flame now.
 * @param flare The flare
 * @param grain The grain now
 * @param airstream How the air flows past it: still, as tested, by default
 * @param make What its make comes to, if worked out already
 * @returns Its light and its size, in `make.target` if given
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { flareLight, grainAt } from "@aeronautic/countermeasures/physics";
 *
 * const result = flareLight(FLARE.mju7, grainAt(FLARE.mju7, 1));
 *
 * console.log(result);
 * ```
 */
export const flareLight = (
  flare: Flare,
  grain: Grain,
  airstream: FlareAirstream = STILL,
  make?: FlareMake,
): FlareLight => {
  const perBand = make?.luminousPerBand ?? luminousPerBand(flare);
  const radiance = make?.radiance ?? flameRadiance(flare);
  const target = make?.target ?? {
    intensityCandelas: 0,
    trailCandelas: 0,
    radiusMeters: 0,
  };
  const still = bandIntensity(flare, grain);
  const share = airstreamShare(
    flare,
    airstream.speedMetersPerSecond ?? 0,
    airstream.densityKilogramsPerCubicMeter ?? SEA_LEVEL_DENSITY,
  );
  const band = still * share;

  target.intensityCandelas = band * perBand;
  target.trailCandelas = still * (1 - share) * flare.trailShare * perBand;
  target.radiusMeters = Math.sqrt(band / (radiance * Math.PI));

  return target;
};

/**
 * The tumbling grain's mean area to the flow: a quarter of its surface, as
 * Cauchy's formula has any convex body's.
 * @param grain The grain
 * @returns m²
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { meanArea, grainAt } from "@aeronautic/countermeasures/physics";
 *
 * const result = meanArea(grainAt(FLARE.mju7, 0));
 *
 * console.log(result);
 * ```
 */
export const meanArea = (grain: Grain): number => grain.surfaceSquareMeters / 4;

/**
 * How hard the air slows the grain, per unit of its speed squared: the drag
 * over the mass and the speed squared.
 * @param flare The flare
 * @param grain The grain now
 * @param densityKilogramsPerCubicMeter The air's density
 * @returns Per metre
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { dragPerSpeed2, grainAt } from "@aeronautic/countermeasures/physics";
 *
 * const result = dragPerSpeed2(FLARE.mju7, grainAt(FLARE.mju7, 1), 1.225);
 *
 * console.log(result);
 * ```
 */
export const dragPerSpeed2 = (
  flare: Flare,
  grain: Grain,
  densityKilogramsPerCubicMeter: number,
): number =>
  grain.massKilograms > 0
    ? (0.5 *
        densityKilogramsPerCubicMeter *
        flare.dragCoefficient *
        meanArea(grain)) /
      grain.massKilograms
    : 0;

/**
 * How fast the unburnt grain would fall in still air, where its drag is its
 * weight.
 * @param flare The flare
 * @param densityKilogramsPerCubicMeter The air's density
 * @returns m/s
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { terminalSpeed } from "@aeronautic/countermeasures/physics";
 *
 * const result = terminalSpeed(FLARE.mju7, 1.225);
 *
 * console.log(result);
 * ```
 */
export const terminalSpeed = (
  flare: Flare,
  densityKilogramsPerCubicMeter: number,
): number =>
  Math.sqrt(
    STANDARD_GRAVITY /
      dragPerSpeed2(flare, grainAt(flare, 0), densityKilogramsPerCubicMeter),
  );

/**
 * The flare at a pressure: the burn rate the pressure gives it, as MTV's
 * goes with the pressure to its exponent. The rest is the same.
 * @param flare The flare, its rate sea level's
 * @param pressurePascals The air's pressure
 * @returns The flare as it burns there
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { flareAtPressure } from "@aeronautic/countermeasures/physics";
 *
 * const result = flareAtPressure(FLARE.mju7, 30_000);
 *
 * console.log(result);
 * ```
 */
export const flareAtPressure = (
  flare: Flare,
  pressurePascals: number,
): Flare => ({
  ...flare,
  burnRateMetersPerSecond:
    flare.burnRateMetersPerSecond *
    (Math.max(pressurePascals, 1) / SEA_LEVEL_PASCALS) **
      flare.pressureExponent,
});

/**
 * The trail's colours as it cools, a table over the e-folds of its light:
 * where the light has fallen by e^-f, the products are as hot as a
 * graybody whose luminance has, and their colour is that one's. The
 * colours are at a luminance of one.
 * @param flare The flare
 * @param chromaticityRgbOf A colour for a temperature, at a luminance of one
 * @param eFolds How far the table goes
 * @param steps Its entries, past the first
 * @returns The colours, red, green and blue in turn
 * @example
 * ```tsx
 * import { FLARE } from "@aeronautic/countermeasures";
 * import { trailColors } from "@aeronautic/countermeasures/physics";
 *
 * const result = trailColors(FLARE.mju7, () => [1, 0.6, 0.2], 5, 32);
 *
 * console.log(result);
 * ```
 */
export const trailColors = (
  flare: Flare,
  chromaticityRgbOf: (
    temperatureKelvin: number,
  ) => readonly [number, number, number],
  eFolds: number,
  steps: number,
): Float32Array => {
  const table = new Float32Array((steps + 1) * 3);
  const hot = blackbodyLuminance(flare.temperatureKelvin);

  for (let step = 0; step <= steps; step++) {
    const wanted = hot * Math.exp((-eFolds * step) / steps);

    // The luminance only falls as it cools: halve the interval on it
    let low = 300;
    let high = flare.temperatureKelvin;

    for (let iteration = 0; iteration < 40; iteration++) {
      const middle = (low + high) / 2;

      if (blackbodyLuminance(middle) > wanted) high = middle;
      else low = middle;
    }

    table.set(chromaticityRgbOf((low + high) / 2), step * 3);
  }

  return table;
};
