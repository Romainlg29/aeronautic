import type { Flight } from "@aeronautic/core";
import { Afterburner, AfterburnerBatch } from "@aeronautic/afterburner/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useRef, useState } from "react";
import { Controls, Note, Toggle } from "./shared/controls";
import { useNewFlight } from "./shared/flights";
import { Nozzle } from "./shared/nozzle";
import { useReadout } from "./shared/readout";
import { Stage } from "./shared/stage";

const CEILING_METERS = 11_000;
const CRUISE_METERS_PER_SECOND = 250;
const PERIOD_SECONDS = 30;

type ClimbProps = {
  flight: Flight;
  line: RefObject<HTMLSpanElement | null>;
  paused: boolean;
};

/** Climbs and descends, writing the flight every frame. */
const Climb: FC<ClimbProps> = ({ flight, line, paused }) => {
  const phase = useRef(0);

  // One object, written in place, so a frame allocates nothing
  const air = useRef({ altitudeMeters: 0, airspeedMetersPerSecond: 0 });

  useFrame((_state, deltaSeconds) => {
    if (!paused) phase.current += deltaSeconds / PERIOD_SECONDS;

    // Up and down again, lingering at the ground and at the top
    const height = 0.5 - 0.5 * Math.cos(phase.current * Math.PI * 2);

    air.current.altitudeMeters = height * CEILING_METERS;
    air.current.airspeedMetersPerSecond =
      Math.sqrt(height) * CRUISE_METERS_PER_SECOND;
    flight.set(air.current);
  });

  useReadout(line, () => {
    const { altitudeMeters, airspeedMetersPerSecond } = air.current;

    return `${(altitudeMeters / 1000).toFixed(1)} km at ${airspeedMetersPerSecond.toFixed(0)} m/s`;
  });

  return null;
};

/** One engine at full reheat, flown from the ground to the tropopause. */
const AltitudeSweep: FC = () => {
  const flight = useNewFlight({});
  const line = useRef<HTMLSpanElement>(null);
  const [paused, setPaused] = useState(false);

  return (
    <Stage
      overlay={
        <>
          <Controls>
            <Toggle label="pause" value={paused} onChange={setPaused} />
          </Controls>
          <Note line={line} />
        </>
      }
    >
      <Climb flight={flight} line={line} paused={paused} />
      <Nozzle />
      <AfterburnerBatch flight={flight} preset="afterburner">
        <Afterburner />
      </AfterburnerBatch>
    </Stage>
  );
};

export default AltitudeSweep;
