import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { useFlight, useFlightFrame } from "@aeronautic/core/react";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
} from "@aeronautic/wing-vapor/react";
import { type FC, useRef } from "react";
import type { Group, Vector3Tuple } from "three";
import { Controls, FlightRange } from "./shared/controls";
import { Exhaust } from "./shared/exhaust";
import { airframeOnly, useFighter } from "./shared/fighter";
import { FlightStage } from "./shared/flight-stage";
import { flyAtMach, pitchTo, useSummerPull } from "./shared/flights";

// One flight, written by the sliders outside the canvas and read by everything
// inside it: the control surfaces, the nozzles, the plumes and the vapour

const SUN_DIRECTION: Vector3Tuple = [5, 10, 5];
const FORWARD: Vector3Tuple = [0, 0, -1];
const TEN_TIMES_A_SECOND = { maximumHertz: 10 };
const MACH = 0.55;
const ALPHA_DEGREES = 12;

/** The fighter, nose up by its angle of attack so it flies level. */
const Fighter: FC = () => {
  const { scene, animations } = useFighter();
  const body = useRef<Group>(null);

  useFlightFrame((flight) => {
    if (body.current) body.current.rotation.x = flight.angleOfAttackRadians;
  });

  return (
    <group ref={body}>
      <primitive object={scene} />
      <Airframe object={scene} animations={animations}>
        <AirframeDefaults>
          <Exhaust />
        </AirframeDefaults>
      </Airframe>
      <WingVapor sunDirection={SUN_DIRECTION} forward={FORWARD}>
        <WingVaporCapture object={scene} filter={airframeOnly} />
        <WingVaporDefaults />
      </WingVapor>
    </group>
  );
};

/** What a HUD would show, rendered ten times a second at most. */
const Readout: FC = () => {
  const mach = useFlight(
    (flight) => flight.mach.toFixed(2),
    TEN_TIMES_A_SECOND,
  );
  const knots = useFlight(
    (flight) => Math.round(flight.airspeedMetersPerSecond * 1.944),
    TEN_TIMES_A_SECOND,
  );
  const air = useFlight((flight) =>
    Math.round(flight.temperatureKelvin - 273.15),
  );
  const spread = useFlight((flight) =>
    (flight.temperatureKelvin - flight.dewPointKelvin).toFixed(1),
  );
  const density = useFlight((flight) => Math.round(flight.densityRatio * 100));

  return (
    <span className="example-note">
      Mach {mach} · {knots} kt · {air} °C, dew point {spread} K below · density{" "}
      {density} % of sea level&apos;s
    </span>
  );
};

/** What the sliders write. The Mach number holds as the altitude changes. */
const FlightControls: FC = () => {
  const mach = useRef(MACH);

  return (
    <Controls>
      <FlightRange
        label="Mach"
        min={0.3}
        max={0.95}
        start={MACH}
        write={(flight, value) => {
          mach.current = value;
          flyAtMach(flight, value);
        }}
      />
      <FlightRange
        label="angle of attack"
        unit="°"
        min={0}
        max={20}
        step={0.5}
        start={ALPHA_DEGREES}
        write={pitchTo}
      />
      <FlightRange
        label="throttle"
        min={0}
        max={1.1}
        start={1.1}
        write={(flight, throttle) => flight.set({ throttle })}
      />
      <FlightRange
        label="altitude"
        unit=" m"
        min={0}
        max={12_000}
        step={100}
        start={300}
        write={(flight, altitudeMeters) =>
          flyAtMach(flight.set({ altitudeMeters }), mach.current)
        }
      />
    </Controls>
  );
};

/** One flight for the whole example, held outside the canvas. */
const OneFlight: FC = () => (
  <FlightStage
    flight={useSummerPull(MACH, ALPHA_DEGREES)}
    camera={[-20, 9, -14]}
    target={[0, 0, 4]}
    floor={null}
    reflections
    daylight
    overlay={
      <>
        <FlightControls />
        <Readout />
      </>
    }
  >
    <Fighter />
  </FlightStage>
);

export default OneFlight;
