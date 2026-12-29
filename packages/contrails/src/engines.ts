import {
  STANDARD_GRAVITY,
  REHEAT_FIRST_ZONE,
  reheatShare,
  type MoistAir,
} from "@aeronautic/core";
import { readDrag } from "./dragTable";
import { reheatConsumption, thrustLapse } from "./thrust";
import type { ContrailAirframe, ContrailFlight } from "./types";

/**
 * What the engines do, for the aircraft to fly as it does.
 * @internal
 */
export type EngineRunning = {
  /** All of them, newtons */
  thrustNewtons: number;

  /** All of them, kilograms a second */
  fuelKilogramsPerSecond: number;

  /** How much of the burner is lit, 0 dry to 1 */
  reheat: number;
};

/** Under this it hardly flies, and would lift its weight at no angle. */
const LEAST_PRESSURE_PASCALS = 1;

/**
 * The thrust the aircraft needs dry: its drag, captured or estimated. A jet
 * cruises where its drag polar's parasite drag is three times that due to
 * lift, C_D0 = 3 k C_L², so at that speed and n g the drag is D₁ (3 + n²) / 4.
 * @param airframe The aircraft
 * @param loadFactor Lift over weight
 * @param pressurePascals The dynamic pressure
 * @param mach The Mach number
 * @returns Newtons
 */
const dragAt = (
  airframe: ContrailAirframe,
  loadFactor: number,
  pressurePascals: number,
  mach: number,
): number => {
  const weight = airframe.massKilograms * STANDARD_GRAVITY;

  if (airframe.drag) {
    const pressure = Math.max(pressurePascals, LEAST_PRESSURE_PASCALS);
    const liftArea = (weight * loadFactor) / pressure;

    return pressure * readDrag(airframe.drag, liftArea, mach);
  }

  return (
    ((weight / Math.max(airframe.liftToDrag, 1)) * (3 + loadFactor ** 2)) / 4
  );
};

/**
 * How hard the engines run.
 *
 * Lit, the core runs at military power, pushed there as the throttle passes
 * the detent, and the burner adds what it is staged to at the dearer
 * consumption reheat has.
 * @param airframe The aircraft
 * @param flight How it flies
 * @param air The air it flies in
 * @returns Their thrust, fuel and reheat
 * @internal
 */
export const runEngines = (
  airframe: ContrailAirframe,
  flight: ContrailFlight,
  air: MoistAir,
): EngineRunning => {
  const engines = Math.max(airframe.engines.length, 1);
  const speed = Math.max(flight.airspeedMetersPerSecond, 0);
  const mach = speed / air.soundMetersPerSecond;
  const pressure = (air.densityKilogramsPerCubicMeter * speed ** 2) / 2;
  const lapse = (power?: "military") =>
    engines *
    thrustLapse(air.pressurePascals, air.temperatureKelvin, mach, power);

  // No more than the engines make dry at this height and speed: past it the
  // aircraft slows, burning no more
  const most = Math.max(airframe.maxThrustNewtons, 0) * lapse();
  const dryMost = Math.min(
    Math.max(airframe.dryThrustNewtons, 0) * lapse("military"),
    most,
  );
  const held = Math.min(
    dragAt(airframe, flight.loadFactor, pressure, mach),
    dryMost,
  );
  const reheat = most > dryMost ? reheatShare(flight.throttle) : 0;
  const consumption = Math.max(airframe.fuelPerThrust, 0);

  // Out here, as an engine with no limit has infinite thrust, and 0 of it is
  // not a number
  if (reheat <= 0) {
    return {
      thrustNewtons: held,
      fuelKilogramsPerSecond: held * consumption,
      reheat,
    };
  }

  const lightOff = Math.min(reheat / REHEAT_FIRST_ZONE, 1);
  const core = held + (dryMost - held) * lightOff;

  return {
    thrustNewtons: core + (most - dryMost) * reheat,
    fuelKilogramsPerSecond:
      (core + (most * reheatConsumption(mach) - dryMost) * reheat) *
      consumption,
    reheat,
  };
};
