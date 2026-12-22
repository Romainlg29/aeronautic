import { AfterburnerBatch } from "@aeronautic/afterburner/react";
import { ControlSurfaces } from "@aeronautic/controls/react";
import { useFlightFrame } from "@aeronautic/core/react";
import { WingVapor } from "@aeronautic/wing-vapor/react";
import { type FC, useRef, useState } from "react";
import type { Group, Vector3Tuple } from "three";
import { useAtmosphereLook } from "./shared/atmosphere";
import { PLUME_EXPOSURE } from "./shared/atmosphere-units";
import { Controls, FlightRange, Range } from "./shared/controls";
import { Exhaust } from "./shared/exhaust";
import { airframeOnly, useFighter } from "./shared/fighter";
import { FlightAtmosphereStage } from "./shared/flight-stage";
import { flyAtMach, useSummerPull } from "./shared/flights";

const MACH = 0.85;
const ALPHA_DEGREES = 12;
const FORWARD: Vector3Tuple = [0, 0, -1];

/** The plumes in the atmosphere's units of light. */
const PROFILE = { exposure: PLUME_EXPOSURE };

/**
 * The fighter, nose up by its angle of attack so it flies level, its vapour
 * in the atmosphere's light: it reddens and dims with the sun as the sky does.
 */
const Fighter: FC = () => {
  const { scene, animations } = useFighter();
  const body = useRef<Group>(null);
  const look = useAtmosphereLook();

  useFlightFrame((flight) => {
    if (body.current) body.current.rotation.x = flight.angleOfAttackRadians;
  });

  return (
    <group ref={body}>
      <primitive object={scene} />
      <AfterburnerBatch preset="afterburner" profile={PROFILE}>
        <ControlSurfaces
          object={scene}
          animations={animations}
          exhaust={<Exhaust />}
        />
      </AfterburnerBatch>
      {/* Not drawn until there is light to draw it in */}
      {look && (
        <WingVapor
          capture={scene}
          captureFilter={airframeOnly}
          look={look}
          forward={FORWARD}
        />
      )}
    </group>
  );
};

/** The fighter pulling hard in humid air under takram's sky. */
const AtmosphereVapor: FC = () => {
  const flight = useSummerPull(MACH, ALPHA_DEGREES);
  const [sunDegrees, setSunDegrees] = useState(20);

  return (
    <FlightAtmosphereStage
      flight={flight}
      sunElevationDegrees={sunDegrees}
      camera={[-20, 6, -14]}
      target={[0, 0, 4]}
      overlay={
        <Controls>
          <Range
            label={`sun ${sunDegrees}°`}
            min={-2}
            max={90}
            step={0.5}
            value={sunDegrees}
            onChange={setSunDegrees}
          />
          <FlightRange
            label="humidity"
            min={0.5}
            max={1}
            start={0.9}
            write={(flown, relativeHumidity) => flown.set({ relativeHumidity })}
          />
          <FlightRange
            label="altitude"
            min={50}
            max={12_000}
            step={50}
            start={300}
            write={(flown, altitudeMeters) =>
              flyAtMach(flown.set({ altitudeMeters }), MACH)
            }
          />
        </Controls>
      }
    >
      <Fighter />
    </FlightAtmosphereStage>
  );
};

export default AtmosphereVapor;
