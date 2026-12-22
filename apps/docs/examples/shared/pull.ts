import type { Flight } from "@aeronautic/core";
import type { VaporAirframe } from "@aeronautic/wing-vapor";
import { angleOfAttackForLoad } from "@aeronautic/wing-vapor/physics";
import { useEffect } from "react";
import { useNewFlight } from "./flights";

/** Written in place each frame: the flight keeps the numbers, not the object. */
const pulling = {
  airspeedMetersPerSecond: 0,
  angleOfAttackRadians: 0,
  loadFactor: 1,
};

/** A flight on a humid summer day, low over the sea. */
export const useSummerFlight = (relativeHumidity: number) => {
  const flight = useNewFlight({
    altitudeMeters: 300,
    temperatureOffsetKelvin: 10,
    relativeHumidity,
  });

  useEffect(() => {
    flight.set({ relativeHumidity });
  }, [flight, relativeHumidity]);

  return flight;
};

/**
 * Flies a wing at a load: a flight model knows the g, and the vapour wants the
 * angle of attack that pulls it.
 * @returns That angle, in radians
 * @hot
 */
export const pull = (
  flight: Flight,
  airframe: VaporAirframe,
  mach: number,
  loadFactor: number,
) => {
  pulling.airspeedMetersPerSecond = mach * flight.values.soundMetersPerSecond;
  pulling.loadFactor = loadFactor;
  pulling.angleOfAttackRadians = angleOfAttackForLoad(
    airframe,
    loadFactor,
    pulling.airspeedMetersPerSecond,
    flight.air,
  );
  flight.set(pulling);

  return pulling.angleOfAttackRadians;
};
