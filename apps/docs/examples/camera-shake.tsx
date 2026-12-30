import { type CameraShake as Shake } from "@aeronautic/core";
import { type FC, useRef } from "react";
import type { Vector3Tuple } from "three";
import { FighterShake } from "./parts/fighter-shake";
import {
  ShakeControls,
  START_AIRSPEED,
  START_SETTINGS,
} from "./parts/shake-controls";
import { Cockpit, PassingGround } from "./parts/shaken-cockpit";
import { useSettings } from "./shared/controls";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

// The pilot's view: rough air, a pull into the buffet, and the jolts

/** The fighter's own eye point, and just ahead of it. */
const EYE: Vector3Tuple = [0, 1, -3.74];
const AHEAD: Vector3Tuple = [0, 0.98, -4];

/** From the seat, in air as rough as you set it. */
const CameraShakeExample: FC = () => {
  const flight = useNewFlight({
    airspeedMetersPerSecond: START_AIRSPEED,
    altitudeMeters: 300,
    throttle: 0.9,
  });
  const shake = useRef<Shake>(null);
  const [settings, change] = useSettings(START_SETTINGS);

  return (
    <FlightStage
      flight={flight}
      camera={EYE}
      target={AHEAD}
      fov={60}
      floor={null}
      reflections
      daylight
      overlay={
        <ShakeControls shake={shake} settings={settings} change={change} />
      }
    >
      <Cockpit />
      <PassingGround />
      <FighterShake shake={shake} settings={settings} />
    </FlightStage>
  );
};

export default CameraShakeExample;
