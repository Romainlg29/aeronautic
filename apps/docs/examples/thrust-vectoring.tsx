import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { type FC, type RefObject, useRef } from "react";
import { Controls, FlightRange, Note } from "./shared/controls";
import { Exhaust } from "./shared/exhaust";
import { useFighter } from "./shared/fighter";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

/** Where an exhaust points, in words. */
const describe = (pitchDegrees: number, yawDegrees: number) =>
  `exhaust ${Math.abs(pitchDegrees).toFixed(1)}° ${pitchDegrees >= 0 ? "up" : "down"}, ` +
  `${Math.abs(yawDegrees).toFixed(1)}° ${yawDegrees >= 0 ? "right" : "left"}`;

/** The fighter, each nozzle turning on the model's own gimbal with the stick. */
const Fighter: FC<{ line: RefObject<HTMLSpanElement | null> }> = ({ line }) => {
  const { scene, animations } = useFighter();

  return (
    <>
      <primitive object={scene} />
      <Airframe object={scene} animations={animations}>
        <AirframeDefaults
          onVector={(pitchDegrees, yawDegrees) => {
            if (!line.current) return;

            line.current.textContent = describe(pitchDegrees, yawDegrees);
          }}
        >
          <Exhaust />
        </AirframeDefaults>
      </Airframe>
    </>
  );
};

/** Thrust vectoring on the fighter's two nozzles, close. */
const ThrustVectoring: FC = () => {
  const flight = useNewFlight({ throttle: 1 });
  const line = useRef<HTMLSpanElement>(null);

  return (
    <FlightStage
      flight={flight}
      camera={[7, 0.6, 14]}
      target={[0, 0, 8]}
      floor={null}
      reflections
      overlay={
        <>
          <Controls>
            <FlightRange
              label="stick, pitch"
              min={-1}
              max={1}
              start={0}
              write={(flown, pitch) => flown.set({ pitch })}
            />
            <FlightRange
              label="pedals"
              min={-1}
              max={1}
              start={0}
              write={(flown, yaw) => flown.set({ yaw })}
            />
            <FlightRange
              label="throttle"
              min={0}
              max={1.1}
              start={1}
              write={(flown, throttle) => flown.set({ throttle })}
            />
          </Controls>
          <Note line={line}>exhaust straight aft</Note>
        </>
      }
    >
      <Fighter line={line} />
    </FlightStage>
  );
};

export default ThrustVectoring;
