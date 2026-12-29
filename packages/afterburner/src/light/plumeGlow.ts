import { standardAtmosphere } from "@aeronautic/core";
import type { JetState } from "../jet/jetTypes";
import { PLUME_FIELD_EXTENT } from "../plumeProfile";
import type { AfterburnerParams, AfterburnerProfile } from "../types";
import { type Burning, emission, extinction, moveTo, readGas } from "./gasAt";

/** Stations down the plume, closest together at the nozzle. */
const STATIONS = 32;
const RINGS = 8;

/** The light a plume throws on what is round it. */
export type PlumeGlow = {
  /**
   * How bright it is seen from the side, linear sRGB: its radiance over the
   * area it shows, in m² of a blackbody at 2000 K. Before the `exposure`
   */
  red: number;
  green: number;
  blue: number;

  /** Where the middle of the light is, in metres from the exit */
  centerMeters: number;

  /** Half the length of the line as spread out as the light */
  halfLengthMeters: number;

  /** And how thick it is */
  radiusMeters: number;
};

/**
 * A plume that throws no light.
 * @internal
 */
export const darkGlow = (): PlumeGlow => ({
  red: 0,
  green: 0,
  blue: 0,
  centerMeters: 0,
  halfLengthMeters: 0,
  radiusMeters: 0,
});

// A station's rings, kept to see how much each hides of the ones inside
const emitted = new Float64Array(RINGS * 3);
const stopped = new Float64Array(RINGS * 3);
const slice = new Float64Array(3);

/**
 * What a slice of the plume sends out sideways, into `slice`: each ring's, less
 * what the rings outside it stop, on its near side and on its far one.
 * @returns The square of the light's radius, weighted by the light
 * @hot
 */
const addRings = (across: number): number => {
  let spread = 0;

  for (let primary = 0; primary < 3; primary++) {
    let whole = 0;
    let depth = 0;
    let sum = 0;

    for (let ring = 0; ring < RINGS; ring++) {
      whole += stopped[ring * 3 + primary] * across * 2;
    }

    for (let ring = RINGS - 1; ring >= 0; ring--) {
      const here = stopped[ring * 3 + primary] * across;
      const outside = depth + here / 2;
      const through = (Math.exp(-outside) + Math.exp(outside - whole)) / 2;
      const radius = (ring + 0.5) * across;
      const light =
        emitted[ring * 3 + primary] * 2 * Math.PI * radius * across * through;

      depth += here;
      sum += light;
      if (primary === 1) spread += light * radius * radius;
    }

    slice[primary] = sum;
  }

  return spread;
};

/** One slice of the plume, into `slice`. @hot */
const readSlice = (x: number, burning: Burning): number => {
  const across = (moveTo(x, burning) * PLUME_FIELD_EXTENT * 0.75) / RINGS;

  for (let ring = 0; ring < RINGS; ring++) {
    readGas((ring + 0.5) * across, across, burning);

    for (let primary = 0; primary < 3; primary++) {
      emitted[ring * 3 + primary] = emission[primary];
      stopped[ring * 3 + primary] = extinction[primary];
    }
  }

  return addRings(across);
};

/**
 * Add a plume's light up, from what its gas emits at its temperature.
 * @param burning The plume
 * @param target Where to write it
 * @hot
 * @internal
 */
export const writeGlow = (burning: Burning, target: PlumeGlow) => {
  const { reachMeters, adaptation } = burning.jet;

  let red = 0;
  let green = 0;
  let blue = 0;
  let first = 0;
  let second = 0;
  let spread = 0;

  for (let index = 0; index < STATIONS; index++) {
    // Half evenly, half by the square: the light is mostly near the nozzle
    const along = (index + 0.5) / STATIONS;
    const x = reachMeters * along * (0.5 + 0.5 * along);
    const length = (reachMeters * (0.5 + along)) / STATIONS;

    spread += readSlice(x, burning) * length;
    red += slice[0] * length;
    green += slice[1] * length;
    blue += slice[2] * length;
    first += slice[1] * length * x;
    second += slice[1] * length * x * x;
  }

  const weight = Math.max(green, 1e-30);
  const center = first / weight;

  target.red = red * adaptation;
  target.green = green * adaptation;
  target.blue = blue * adaptation;
  target.centerMeters = center;
  // An even line's variance is a third of its half-length's square,
  // but the light is brightest at the nozzle, and none comes from ahead of it
  target.halfLengthMeters = Math.min(
    Math.sqrt(3 * Math.max(second / weight - center * center, 0)),
    center,
  );
  // And an even disc's mean square radius is half its own
  target.radiusMeters = Math.sqrt((2 * spread) / weight);
};

/**
 * The light a plume throws on what is round it, worked out from the
 * temperature and the size of its gas.
 * @param params The engine
 * @param jet The jet it makes, from `jetState`
 * @param profile The air it runs in
 * @returns How bright, and the line it comes from
 * @example
 * ```tsx
 * import { resolveAfterburnerParams, resolveAfterburnerProfile } from "@aeronautic/afterburner";
 * import { jetState, plumeGlow } from "@aeronautic/afterburner/physics";
 *
 * const params = resolveAfterburnerParams({}, "afterburner");
 * const profile = resolveAfterburnerProfile({}, "afterburner");
 * const glow = plumeGlow(params, jetState(params, 1.1, profile), profile);
 *
 * console.log(glow.green * profile.exposure);
 * ```
 */
export const plumeGlow = (
  params: AfterburnerParams,
  jet: JetState,
  profile: AfterburnerProfile,
): PlumeGlow => {
  const glow = darkGlow();

  writeGlow(
    { params, jet, profile, ambientKelvin: airTemperature(profile) },
    glow,
  );

  return glow;
};

/**
 * How warm the air is, in kelvin.
 * @internal
 */
export const airTemperature = ({
  altitudeMeters,
  temperatureOffsetKelvin,
}: AfterburnerProfile): number =>
  Math.max(
    standardAtmosphere(altitudeMeters).temperatureKelvin +
      temperatureOffsetKelvin,
    1,
  );
