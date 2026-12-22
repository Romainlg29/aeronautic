import { Flight } from "@aeronautic/core";
import { useInstance } from "@aeronautic/core/react";

/** What a flight starts from: any of its fields. */
type Start = ConstructorParameters<typeof Flight>[0];

/** One flight for as long as the example is on the page. */
export const useNewFlight = (start: Start) =>
  useInstance(() => new Flight(start), []);

/** Flies at a Mach number, in the air the flight is in now. */
export const flyAtMach = (flight: Flight, mach: number) =>
  flight.set({
    airspeedMetersPerSecond: mach * flight.values.soundMetersPerSecond,
  });

/** Pulls the stick back far enough to show the elevons for an angle. */
export const pitchTo = (flight: Flight, degrees: number) =>
  flight.set({
    angleOfAttackRadians: (degrees * Math.PI) / 180,
    pitch: degrees / 20,
  });

/** Low over the sea on a humid summer day, pulling, in full reheat. */
export const useSummerPull = (mach: number, alphaDegrees: number) =>
  useInstance(() => {
    const flight = new Flight({
      altitudeMeters: 300,
      temperatureOffsetKelvin: 10,
      relativeHumidity: 0.9,
      throttle: 1.1,
    });

    pitchTo(flight, alphaDegrees);

    return flyAtMach(flight, mach);
  }, []);
