import { moistAir } from "@aeronautic/core";
import { angleOfAttackForLoad } from "@aeronautic/wing-vapor/physics";
import type { WingVaporHandle } from "@aeronautic/wing-vapor/react";
import { useMemo } from "react";

/** Written in place each frame: the vapour keeps the numbers, not the object. */
const flight = { airspeedMetersPerSecond: 0, angleOfAttackRadians: 0 };

/** A humid summer day, low over the sea. */
const SUMMER = { altitudeMeters: 300, temperatureOffsetKelvin: 10 };

/** That day at a humidity: as the vapour takes it, and what it comes to. */
export const useSummerAir = (relativeHumidity: number) =>
  useMemo(
    () => ({
      day: { ...SUMMER, relativeHumidity },
      air: moistAir(
        SUMMER.altitudeMeters,
        relativeHumidity,
        SUMMER.temperatureOffsetKelvin,
      ),
    }),
    [relativeHumidity],
  );

/**
 * Flies a wing at a load: a flight model knows the g, and the vapour wants the
 * angle of attack that pulls it.
 * @returns That angle, in radians
 * @hot
 */
export const pull = (
  vapor: WingVaporHandle,
  air: ReturnType<typeof moistAir>,
  mach: number,
  loadFactor: number,
) => {
  flight.airspeedMetersPerSecond = mach * air.soundMetersPerSecond;
  flight.angleOfAttackRadians = angleOfAttackForLoad(
    vapor.airframe,
    loadFactor,
    flight.airspeedMetersPerSecond,
    air,
  );
  vapor.updateFlight(flight);

  return flight.angleOfAttackRadians;
};
