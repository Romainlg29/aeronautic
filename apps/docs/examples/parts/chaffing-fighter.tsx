import {
  Countermeasures,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import { type FC, type RefObject, useEffect, useRef } from "react";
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

/** Two flares a burst, two bursts. */
const FLARES = {
  burst: 2,
  burstIntervalSeconds: 0.1,
  salvo: 2,
  salvoIntervalSeconds: 0.5,
  payload: "flare" as const,
};

const AIR = { altitudeMeters: 3000 };

type ChaffingFighterProps = {
  settings: ChaffSettings;
  daylight: Daylight;

  /** Whether chaff is being let go */
  held: boolean;

  /** How many times the flares were fired */
  flares?: number;
  line: RefObject<HTMLSpanElement | null>;
};

/** The fighter flying in daylight, letting chaff go. */
export const ChaffingFighter: FC<ChaffingFighterProps> = ({
  settings,
  daylight,
  held,
  flares,
  line,
}) => {
  const { scene } = useFlyingFighter();
  const chaff = useRef<CountermeasuresHandle>(null);

  useEffect(() => {
    if (!held) return;

    const fire = () => chaff.current?.fire(HELD);
    const timer = setInterval(fire, HELD_EVERY_MILLISECONDS);

    fire();

    return () => clearInterval(timer);
  }, [held]);

  useReadout(line, () => {
    if (!chaff.current) return;

    const { chaffClouds, chaffFallMetersPerSecond, chaffTiltRadians } =
      chaff.current;

    return (
      `${chaffClouds} clouds · each 3.7 million fibres, sinking at ` +
      `${chaffFallMetersPerSecond.toFixed(2)} m/s, within ` +
      `${written.degrees(chaffTiltRadians)} of level · ` +
      `the sun ${(daylight.lux / 1000).toFixed(0)} klux`
    );
  });

  return (
    <group>
      <primitive object={scene} />
      <Countermeasures
        ref={chaff}
        flight={AIRSPEEDS[settings.airspeed].flight}
        air={AIR}
        look={daylight.look}
        program={FLARES}
        fire={flares}
        quality="ultra"
      />
    </group>
  );
};
