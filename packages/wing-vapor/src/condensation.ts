import {
  AIR_CP,
  AIR_GAS_CONSTANT,
  LATENT_HEAT,
  mixing_ratio,
  saturation_pressure,
  VAPOUR_RATIO,
  type MoistAir,
} from "@aeronautic/core";

// What happens to a parcel of air the aircraft drops the pressure on
//
// Air sweeping past a wing, round a vortex or over a supersonic pocket has its
// pressure dropped in well under a millisecond. Nothing has time to conduct
// heat in or out, so it expands adiabatically and cools: by about a degree
// for every one and a quarter per cent of pressure, near the ground. Cool it
// past its dew point and the vapour in it condenses on the aerosol that is
// always there, and that is the white
//
// The condensing vapour gives up its latent heat, which warms the parcel back
// towards its dew point and holds the cloud to far less water than a dry
// expansion would suggest. So the parcel is solved on the moist adiabat: the
// temperature at which the heat the vapour gives up is exactly what the
// expansion took. When the pressure recovers, behind a shock or out of a
// vortex, the droplets evaporate as fast as they formed, which is why vapour
// ends in a hard edge rather than drifting away

// The lowest pressure ratio the table covers. Under this the flow would have
// to be at several times the speed of sound locally, which nothing here makes
export const CONDENSATION_MIN_RATIO = 0.3;

// Entries in the table, from that ratio to one
export const CONDENSATION_TEXELS = 128;

// The humidities the table holds besides the day's own, as a share of it
// Air is not uniformly moist: a few per cent either way is enough to break a
// vapour sheet into the patches and wisps footage always shows
export const DEFAULT_HUMIDITY_SPREAD = 0.06;

/**
 * One parcel after its expansion.
 */
export type Condensate = {
  /** Where it settled, in kelvin, the latent heat given back included */
  temperatureK: number;

  /** Liquid water per kilogram of dry air */
  liquid: number;

  /** Liquid water per cubic metre, in kilograms */
  waterKgPerM3: number;
};

// Close enough to the parcel's temperature to stop, in kelvin
const NEWTON_SETTLED_K = 1e-9;

/**
 * How fast the saturated mixing ratio climbs with temperature: the Magnus
 * fit's own slope, through the mixing ratio's.
 * @param temperature_k The temperature
 * @param vapour_pa Its saturation pressure
 * @param pressure_pa The parcel's pressure
 * @returns Per kelvin
 */
const mixing_ratio_slope = (
  temperature_k: number,
  vapour_pa: number,
  pressure_pa: number,
): number => {
  const over = temperature_k - 273.15 + 243.04;
  const dry_pa = Math.max(pressure_pa - vapour_pa, 1);

  return (
    (VAPOUR_RATIO * pressure_pa * vapour_pa * 17.625 * 243.04) /
    (dry_pa * dry_pa * over * over)
  );
};

/**
 * Expand a parcel of the free air to a lower pressure, and see what condenses.
 * @param pressure_ratio The local pressure over the free stream's, at most one
 * @param air The free stream
 * @param humidity_scale How much more vapour this parcel carries than the
 *   day's average, one being as much
 * @returns The parcel
 */
export const condensate = (
  pressure_ratio: number,
  air: MoistAir,
  humidity_scale = 1,
): Condensate => {
  const ratio = Math.min(Math.max(pressure_ratio, 1e-3), 1);
  const pressure_pa = air.pressurePa * ratio;

  // Dry, straight down the adiabat: T p^(-R/cp) is held
  const dry_k = air.temperatureK * Math.pow(ratio, AIR_GAS_CONSTANT / AIR_CP);

  const water = air.mixingRatio * Math.max(humidity_scale, 0);

  const saturated = (temperature_k: number) =>
    mixing_ratio(saturation_pressure(temperature_k), pressure_pa);

  const density = (temperature_k: number) =>
    pressure_pa / (AIR_GAS_CONSTANT * temperature_k);

  if (water <= saturated(dry_k)) {
    return { temperatureK: dry_k, liquid: 0, waterKgPerM3: 0 };
  }

  // The heat balance cp (T - T_dry) = L (w - w_s(T)) rises monotonically with
  // T, negative at the dry adiabat and positive at the free stream's own
  // temperature, so the root is between them. It is convex too, w_s curving
  // up, so Newton's steps from the warm end only fall towards it: a handful,
  // where halving takes forty, and the table has hundreds of parcels
  const warmest_k = Math.max(air.temperatureK, dry_k + 1e-3);
  let temperature_k = warmest_k;

  for (let iteration = 0; iteration < 40; iteration++) {
    const vapour_pa = saturation_pressure(temperature_k);
    const balance =
      AIR_CP * (temperature_k - dry_k) -
      LATENT_HEAT * (water - mixing_ratio(vapour_pa, pressure_pa));
    const slope =
      AIR_CP +
      LATENT_HEAT * mixing_ratio_slope(temperature_k, vapour_pa, pressure_pa);
    const next = Math.min(
      Math.max(temperature_k - balance / slope, dry_k),
      warmest_k,
    );
    const moved = Math.abs(next - temperature_k);

    temperature_k = next;

    if (moved < NEWTON_SETTLED_K) break;
  }

  const liquid = Math.max(water - saturated(temperature_k), 0);

  return {
    temperatureK: temperature_k,
    liquid,
    waterKgPerM3: liquid * density(temperature_k),
  };
};

// The moistest patch of air is held just short of saturation: moister than
// that and the air itself would be a cloud, everywhere, aircraft or not
export const MOISTEST_HUMIDITY = 0.995;

/**
 * How much moister than the day's average its moistest patches are.
 * @param air The free stream
 * @param spread How uneven the moisture is, as a share
 * @returns The humidity scale, never past saturation
 */
export const moistest = (air: MoistAir, spread: number): number =>
  Math.max(
    Math.min(
      1 + Math.max(spread, 0),
      MOISTEST_HUMIDITY / Math.max(air.relativeHumidity, 1e-3),
    ),
    1,
  );

/**
 * The pressure ratio a table entry stands for.
 * @param texel Which entry, 0 to `CONDENSATION_TEXELS - 1`
 * @returns The pressure ratio
 */
export const condensation_ratio_at = (texel: number): number =>
  CONDENSATION_MIN_RATIO +
  ((1 - CONDENSATION_MIN_RATIO) * texel) / (CONDENSATION_TEXELS - 1);

/**
 * Liquid water against local pressure, for the shader to look up.
 *
 * Four floats an entry, in grams per cubic metre: the drier parcel, the day's
 * own, the moister one, and the temperature drop of the day's parcel, kelvin.
 * Worked out once per day and altitude, never per frame.
 * @param air The free stream
 * @param spread How much drier and moister the outer two channels are
 * @param target Where to write it, `CONDENSATION_TEXELS * 4` floats
 * @returns target
 */
export const condensation_table = (
  air: MoistAir,
  spread = DEFAULT_HUMIDITY_SPREAD,
  target = new Float32Array(CONDENSATION_TEXELS * 4),
): Float32Array => {
  for (let texel = 0; texel < CONDENSATION_TEXELS; texel++) {
    const ratio = condensation_ratio_at(texel);
    const day = condensate(ratio, air, 1);

    target[texel * 4] = condensate(ratio, air, 1 - spread).waterKgPerM3 * 1000;
    target[texel * 4 + 1] = day.waterKgPerM3 * 1000;
    target[texel * 4 + 2] =
      condensate(ratio, air, moistest(air, spread)).waterKgPerM3 * 1000;
    target[texel * 4 + 3] = air.temperatureK - day.temperatureK;
  }

  return target;
};

/**
 * How far one cubic metre of cloud dims light passing through it.
 *
 * Droplets of a micron or more are large against visible light, so each one
 * blocks twice its cross-section, whatever the colour: the extinction
 * paradox. Hence white, and hence no tint to what shows through.
 * @param water_kg_m3 Liquid water, kilograms per cubic metre
 * @param droplet_radius_m The droplets' effective radius
 * @returns The extinction coefficient, per metre
 */
export const cloud_extinction = (
  water_kg_m3: number,
  droplet_radius_m: number,
): number => (3 * water_kg_m3) / (2 * 1000 * Math.max(droplet_radius_m, 1e-8));

/**
 * How far below its dew point a parcel must be expanded to.
 * The pressure ratio at which the free air just saturates, dry adiabatically.
 * @param air The free stream
 * @returns The pressure ratio, or zero if no expansion short of the table's
 *   floor will do it
 */
export const saturation_ratio = (air: MoistAir): number => {
  let low = CONDENSATION_MIN_RATIO;
  let high = 1;

  if (condensate(low, air).liquid <= 0) {
    return 0;
  }

  for (let iteration = 0; iteration < 40; iteration++) {
    const middle = (low + high) / 2;

    if (condensate(middle, air).liquid > 0) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return low;
};
