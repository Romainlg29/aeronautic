import { type CameraShake as Shake } from "@aeronautic/core";
import { CameraShake } from "@aeronautic/core/react";
import { type FC, useRef, useState } from "react";
import type { Vector3Tuple } from "three";
import { ShakeControls } from "./parts/shake-controls";
import { Cockpit, PassingGround } from "./parts/shaken-cockpit";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

// The pilot's view: rough air, a pull into the buffet, and the jolts

/** The fighter's own eye point, and just ahead of it. */
const EYE: Vector3Tuple = [0, 1, -3.74];
const AHEAD: Vector3Tuple = [0, 0.98, -4];

/** From the seat, in air as rough as you set it. */
const CameraShakeExample: FC = () => {
  const flight = useNewFlight({
    airspeedMetersPerSecond: 200,
    altitudeMeters: 300,
    throttle: 0.9,
  });
  const shake = useRef<Shake>(null);
  const [gusts, setGusts] = useState(1.5);
  const [strength, setStrength] = useState(1);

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
        <ShakeControls
          shake={shake}
          gusts={gusts}
          onGusts={setGusts}
          strength={strength}
          onStrength={setStrength}
        />
      }
    >
      <Cockpit />
      <PassingGround />
      <CameraShake
        ref={shake}
        gustMetersPerSecond={gusts}
        strength={strength}
      />
    </FlightStage>
  );
};

export default CameraShakeExample;
