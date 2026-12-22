import { Lights } from "@aeronautic/lights/react";
import { type FC, useState } from "react";
import { Switches } from "./parts/lights-controls";
import { AtmosphereStage } from "./shared/atmosphere";
import { LUMINANCE_SCALE } from "./shared/atmosphere-units";
import { Controls, Range } from "./shared/controls";
import { useFighter, useLensesUnlit } from "./shared/fighter";
import {
  ALL_LIGHTS_ON,
  FighterLights,
  type LightSwitches,
} from "./shared/fighter-lights";

/** On the approach, gear down. */
const ALTITUDE_METERS = 300;

/** Civil twilight ends with the sun 6° below the horizon. */
const SUN_DEGREES = -4;

/** The fighter, its lights on its own nodes, in the atmosphere's units. */
const Fighter: FC<{ switches: LightSwitches }> = ({ switches }) => {
  const { scene, nodes } = useFighter();

  useLensesUnlit(scene);

  return (
    <>
      <primitive object={scene} />
      {/* The lights are in candelas: one cd/m² is this much on screen */}
      <Lights altitudeMeters={ALTITUDE_METERS} exposure={LUMINANCE_SCALE}>
        <FighterLights nodes={nodes} switches={switches} />
      </Lights>
    </>
  );
};

/** The fighter on its approach at dusk, every light on, the sun yours. */
const AtmosphereLights: FC = () => {
  const [sunDegrees, setSunDegrees] = useState(SUN_DEGREES);
  const [switches, setSwitches] = useState(ALL_LIGHTS_ON);

  return (
    <AtmosphereStage
      sunElevationDegrees={sunDegrees}
      altitudeMeters={ALTITUDE_METERS}
      camera={[-26, 6, -20]}
      target={[0, -1, 0]}
      overlay={
        <Controls>
          <Range
            label="sun"
            reading={`${sunDegrees}°`}
            min={-10}
            max={20}
            step={0.5}
            value={sunDegrees}
            onChange={setSunDegrees}
          />
          <Switches switches={switches} onChange={setSwitches} />
        </Controls>
      }
    >
      <Fighter switches={switches} />
    </AtmosphereStage>
  );
};

export default AtmosphereLights;
