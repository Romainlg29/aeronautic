import { REFERENCE_TEMPERATURE_KELVIN } from "../blackbody";
import type { JetState } from "../jet/jetTypes";
import {
  clamp,
  jetCentreline,
  jetHalfWidth,
  PLUME_SOOT_FLAME_KELVIN,
  smoothstep,
} from "../plumeProfile";
import type { AfterburnerParams, AfterburnerProfile } from "../types";
import { readBlackbody } from "./blackbodyTable";

// The steady jet of `nodes/gas` on the CPU, its eddies left out: they move the
// light about and hardly change how much there is

/** What a plume's light is worked out from. @internal */
export type Burning = {
  params: AfterburnerParams;
  jet: JetState;
  profile: AfterburnerProfile;
  ambientKelvin: number;
};

/** What the gas is made of all the way across the jet at one station. */
const station = {
  centre: 0,
  halfWidth: 0,
  coreRadius: 0,
  shearWidth: 0,
  coreKelvin: 0,
  expanding: 0,
  inviscid: 0,
  behind: 0,
  hotLength: 0,
  started: 0,
  swing: 0,
};

/** What the gas is at one point of it. */
const gas = { mixture: 0, kelvin: 0, dense: 0 };

const glow = new Float64Array(3);

/** Soot's absorption in each primary over its at 550 nm, as in `gas/light`. */
const SOOT_SPECTRUM = Float64Array.of(550 / 610, 1, 550 / 465);

/** What the gas last read emits, and what it stops, a metre, per primary. @internal */
export const emission = new Float64Array(3);
/** @internal */
export const extinction = new Float64Array(3);

/** Where the station stands in the shock train. @hot */
const writeCell = (x: number, { jet, profile }: Burning) => {
  const spacing = Math.max(jet.shockSpacingMeters, 1e-5);
  const cells = x / spacing - jet.firstDisk;
  const trainLength = Math.max(jet.shockLengthMeters, 1e-5);

  station.expanding = 1 - smoothstep(0, jet.firstDisk * spacing, x);
  station.behind = cells - Math.floor(cells);
  station.started = smoothstep(-0.15, 0, cells);
  station.hotLength = clamp(
    2.5 / Math.max(profile.shockRelaxation, 0.5),
    0.05,
    0.9,
  );
  station.swing =
    jet.shockHeat * Math.exp((-Math.max(cells, 0) * spacing) / trainLength);
  station.inviscid =
    jet.radiusMeters * clamp(1 - (x / trainLength) * 0.65, 0.12, 1);
};

/**
 * Move to a station down the plume.
 * @param x Metres from the exit
 * @param burning The plume
 * @returns The jet's half-width there, in metres
 * @hot
 * @internal
 */
export const moveTo = (x: number, burning: Burning): number => {
  const { jet } = burning;
  const core = clamp(x / Math.max(jet.coreLengthMeters, 1e-5), 0, 1);

  writeCell(x, burning);
  station.halfWidth = jetHalfWidth(x, jet);
  // Faded out over the last of its reach, as it is drawn
  station.centre =
    jetCentreline(x, jet) *
    (1 - smoothstep(0.7 * jet.reachMeters, jet.reachMeters, x));
  station.coreRadius = jet.radiusMeters * (1 - core);
  station.shearWidth = Math.max(
    station.halfWidth - station.coreRadius,
    jet.radiusMeters * 0.04,
  );
  station.coreKelvin =
    jet.temperatureKelvin +
    Math.max(jet.lipTemperatureKelvin - jet.temperatureKelvin, 0) *
      station.expanding;

  return station.halfWidth;
};

/** How much of a point is behind a disk or in the barrel shock. @hot */
const shockedShare = (radius: number, across: number): number => {
  const { behind, hotLength, inviscid } = station;
  const share = radius / Math.max(inviscid, 1e-5);
  const lozenge =
    Math.abs(behind - hotLength * 0.5) / (hotLength * 0.5) + share / 0.85;
  const cooled = 1 - 0.55 * clamp(behind / hotLength, 0, 1);
  const hot = (1 - smoothstep(0.2, 1.05, lozenge)) * cooled;

  // The barrel shock's sheet, averaged over the ring it is read for
  const barrel = 0.55 + behind * (1 - behind) * 1.4;
  const width = Math.max(0.06, (across / Math.max(inviscid, 1e-5)) * 0.5);
  const from = (share - barrel) / width;

  return Math.max(hot, 2 ** -(from * from) * (0.06 / width) * 0.55);
};

/** How much exhaust there is at a point, how hot and how dense. @hot */
const mix = (radius: number, across: number, burning: Burning) => {
  const { jet, ambientKelvin } = burning;
  const { swing, started, expanding } = station;
  const into = Math.max(radius - station.coreRadius, 0) / station.shearWidth;
  const mixture = station.centre * 2 ** -(into * into);
  const mixed =
    ambientKelvin +
    (station.coreKelvin - ambientKelvin) * mixture +
    (jet.afterburningKelvin + jet.kineticKelvin) * mixture * (1 - mixture) * 4;

  const hot = shockedShare(radius, across);
  const cell = hot * started - (1 - hot) * (1 - expanding) * 0.6;
  const disked = (hot * started * swing) / Math.max(jet.shockHeat, 1e-5);
  const relit = jet.afterburningKelvin * jet.breathes * disked * mixture;

  gas.mixture = mixture;
  gas.dense = Math.min(
    (jet.thinning + (1 - jet.thinning) * expanding) *
      (1 + (jet.compression - 1) * disked),
    1,
  );
  gas.kelvin = Math.max(
    mixed + (mixed - ambientKelvin) * ((1 + swing) ** cell - 1) + relit,
    1,
  );
};

/**
 * What the gas emits and stops at a radius of the station, into `emission` and
 * `extinction`.
 * @param radius Metres from the axis
 * @param across How wide a ring it stands for, in metres
 * @param burning The plume
 * @hot
 * @internal
 */
export const readGas = (radius: number, across: number, burning: Burning) => {
  mix(radius, across, burning);

  const { params, jet, profile } = burning;
  const { kelvin } = gas;
  const carried = gas.dense * gas.mixture;
  const flame = smoothstep(
    PLUME_SOOT_FLAME_KELVIN[0],
    PLUME_SOOT_FLAME_KELVIN[1],
    kelvin,
  );
  const soot =
    params.sootPerMeter *
    jet.sootFormed *
    carried *
    (jet.sootSurvival + (1 - jet.sootSurvival) * flame);
  const particles = params.particlesPerMeter * carried;
  const activated = Math.exp(
    Math.min(
      profile.activationKelvin *
        (1 / REFERENCE_TEMPERATURE_KELVIN - 1 / kelvin),
      6,
    ),
  );
  const burner = 1 + (jet.burner - 1) * jet.breathes;
  const band = params.bandStrength * burner * carried * activated;
  const { bandColor } = params;

  readBlackbody(kelvin, glow);

  for (let primary = 0; primary < 3; primary++) {
    const absorbed = soot * SOOT_SPECTRUM[primary];

    emission[primary] =
      (absorbed + particles * (1 - params.particleAlbedo)) * glow[primary];
    extinction[primary] = absorbed + particles;
  }

  emission[0] += bandColor.r * band;
  emission[1] += bandColor.g * band;
  emission[2] += bandColor.b * band;
};
