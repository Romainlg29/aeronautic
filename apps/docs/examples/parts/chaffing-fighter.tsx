import {
  Countermeasures,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import { type FC, type RefObject, useEffect } from "react";
import { useFlyingFighter } from "../shared/fighter";
import { useReadout, written } from "../shared/readout";
import type { Daylight } from "./chaff-daylight";
import { AIRSPEEDS, type ChaffSettings } from "./chaff-controls";

/**
 * Held down, the dispensers take turns, a cartridge every twentieth of a
 * second: at 250 m/s a cloud every 12.5 m, about its own length.
 */
const HELD = {
  burst: 4,
  burstIntervalSeconds: 0.05,
  salvo: 1,
  salvoIntervalSeconds: 0.2,
  payload: "chaff" as const,
};
const HELD_EVERY_MILLISECONDS = 200;

type ChaffingFighterProps = {
  /** What it lets go, to fire flares too */
  countermeasures: RefObject<CountermeasuresHandle | null>;
  settings: ChaffSettings;
  daylight: Daylight;

  /** Whether chaff is being let go */
  held: boolean;

  line: RefObject<HTMLSpanElement | null>;
};

/** The fighter flying in daylight, letting chaff go. */
export const ChaffingFighter: FC<ChaffingFighterProps> = ({
  countermeasures,
  settings,
  daylight,
  held,
  line,
}) => {
  const { scene } = useFlyingFighter();

  useEffect(() => {
    if (!held) return;

    const fire = () => countermeasures.current?.fire(HELD);
    const timer = setInterval(fire, HELD_EVERY_MILLISECONDS);

    fire();

    return () => clearInterval(timer);
  }, [countermeasures, held]);

  useReadout(line, () => {
    if (!countermeasures.current) return;

    const { state, chaffFallMetersPerSecond, chaffTiltRadians } =
      countermeasures.current;

    return (
      `${state.chaffClouds} clouds · each 3.7 million fibres, sinking at ` +
      `${chaffFallMetersPerSecond.toFixed(2)} m/s, within ` +
      `${written.degrees(chaffTiltRadians)} of level · ` +
      `the sun ${(daylight.lux / 1000).toFixed(0)} klux`
    );
  });

  return (
    <group>
      <primitive object={scene} />
      <Countermeasures
        ref={countermeasures}
        {...daylight.light}
        airspeedMetersPerSecond={AIRSPEEDS[settings.airspeed].metersPerSecond}
        loadFactor={settings.loadFactor}
        altitudeMeters={3000}
        // Two flares a burst, two bursts
        burst={2}
        burstIntervalSeconds={0.1}
        salvo={2}
        salvoIntervalSeconds={0.5}
        quality="ultra"
      />
    </group>
  );
};
