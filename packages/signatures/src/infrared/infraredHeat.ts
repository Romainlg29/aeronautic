import {
  clampThrottle,
  type FlightValues,
  reheatShare,
} from "@aeronautic/core";

const { min } = Math;

// How much of the air's speed a turbulent boundary layer turns back into heat,
// the cube root of air's Prandtl number, times (gamma - 1) / 2
const RECOVERY = 0.89 * 0.2;

/** How hot the parts of an aircraft are, and how its engines burn. */
export type InfraredHeat = {
  skinKelvin: number;

  /**
   * What is behind the aircraft as a seeker sees it. `infraredHeat` makes it
   * the air's own; near 0 is a clear sky seen from below
   */
  backgroundKelvin: number;

  /** What is seen up the nozzles */
  engineKelvin: number;

  /** The gas as it leaves */
  exhaustKelvin: number;

  /** How much of the burner is lit, 0 to 1 */
  reheat: number;

  /** The air's pressure over sea level's: a thinner exhaust shines less */
  pressureRatio: number;
};

/**
 * An engine's temperatures, by the names of `<Afterburner>`'s settings, so an
 * engine written for one does for the other.
 */
export type InfraredEngine = {
  /** The gas as it leaves at full dry thrust, 750 by default */
  dryTemperatureKelvin?: number;

  /**
   * The gas as it leaves at full reheat, 1500 by default. Without a burner, the
   * same as at full dry thrust
   */
  exitTemperatureKelvin?: number;

  /**
   * How far above the air's its temperature is at idle, as a share of what it
   * is at full dry thrust, 0.4 by default
   */
  idleTemperature?: number;
};

const TURBOFAN: InfraredEngine = {};

const createHeat = (): InfraredHeat => ({
  skinKelvin: 0,
  backgroundKelvin: 0,
  engineKelvin: 0,
  exhaustKelvin: 0,
  reheat: 0,
  pressureRatio: 0,
});

/**
 * How hot an aircraft is as it flies: its skin by its speed, its engines by the
 * throttle. What the air and a minute at that throttle make of it.
 * @param flight A flight's `values`: its Mach number, its air and its throttle
 * @param engine Its engine's temperatures. A low-bypass turbofan's by default
 * @param target Where to write it. Pass your own in a frame, as the default is
 *   a new object
 * @returns The target
 * @example
 * ```ts
 * import { Flight } from "@aeronautic/core";
 * import { infraredHeat } from "@aeronautic/signatures";
 *
 * const flight = new Flight({ airspeedMetersPerSecond: 290, throttle: 1.1 });
 *
 * infraredHeat(flight.values).exhaustKelvin; // 1500, at full reheat
 * ```
 * @hot
 */
export const infraredHeat = (
  flight: Readonly<
    Pick<
      FlightValues,
      "mach" | "temperatureKelvin" | "pressureRatio" | "throttle"
    >
  >,
  engine: InfraredEngine = TURBOFAN,
  target: InfraredHeat = createHeat(),
): InfraredHeat => {
  // The Rust reader's `Flying::heat` has these operations in this order
  const { mach, temperatureKelvin } = flight;
  const throttle = clampThrottle(flight.throttle);
  const full = engine.dryTemperatureKelvin ?? 750;
  const lit = engine.exitTemperatureKelvin ?? 1500;
  const idle = engine.idleTemperature ?? 0.4;
  const share = idle + (1 - idle) * min(throttle, 1);
  const dry = temperatureKelvin + (full - temperatureKelvin) * share;
  const reheat = reheatShare(throttle);

  target.skinKelvin = temperatureKelvin * (1 + RECOVERY * mach * mach);
  target.backgroundKelvin = temperatureKelvin;
  target.engineKelvin = dry;
  target.exhaustKelvin = dry + (lit - dry) * reheat;
  target.reheat = reheat;
  target.pressureRatio = flight.pressureRatio;

  return target;
};
