import {
  Afterburner,
  AfterburnerBatch,
  type AfterburnerBatchHandle,
} from "@aeronautic/afterburner/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useRef, useState } from "react";
import { Controls, Note, Toggle } from "./shared/controls";
import { Nozzle } from "./shared/nozzle";
import { useReadout } from "./shared/readout";
import { Stage } from "./shared/stage";

const CEILING_METERS = 11_000;
const CRUISE_METERS_PER_SECOND = 250;
const PERIOD_SECONDS = 30;

type ClimbProps = {
  batch: RefObject<AfterburnerBatchHandle | null>;
  line: RefObject<HTMLSpanElement | null>;
  paused: boolean;
};

/** Climbs and descends, writing the batch's profile every frame. */
const Climb: FC<ClimbProps> = ({ batch, line, paused }) => {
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
    batch.current?.updateProfile(air.current);
  });

  useReadout(line, () => {
    const { altitudeMeters, airspeedMetersPerSecond } = air.current;

    return `${(altitudeMeters / 1000).toFixed(1)} km at ${airspeedMetersPerSecond.toFixed(0)} m/s`;
  });

  return null;
};

/** One engine at full reheat, flown from the ground to the tropopause. */
const AltitudeSweep: FC = () => {
  const batch = useRef<AfterburnerBatchHandle>(null);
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
      <Climb batch={batch} line={line} paused={paused} />
      <Nozzle />
      <AfterburnerBatch ref={batch} preset="afterburner">
        <Afterburner />
      </AfterburnerBatch>
    </Stage>
  );
};

export default AltitudeSweep;
