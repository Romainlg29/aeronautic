import type { LightsSwitches } from "@aeronautic/lights";
import { Lights } from "@aeronautic/lights/react";
import { type FC, useState } from "react";
import { ALL_ON, Switches } from "./parts/lights-controls";
import { AtmosphereStage } from "./shared/atmosphere";
import { LUMINANCE_SCALE } from "./shared/atmosphere-units";
import { Controls, Range } from "./shared/controls";
import { useFighter, useLamps, useLensesUnlit } from "./shared/fighter";

/** On the approach, gear down. */
const AIR = { altitudeMeters: 300 };

/** Civil twilight ends with the sun 6° below the horizon. */
const SUN_DEGREES = -4;

/** The lights are in candelas: one cd/m² is this much on screen. */
const LOOK = { exposure: LUMINANCE_SCALE };

/** The fighter, its lights on its own nodes, in the atmosphere's units. */
const Fighter: FC<{ switches: LightsSwitches }> = ({ switches }) => {
  const { scene, nodes } = useFighter();
  const lamps = useLamps(nodes);

  useLensesUnlit(scene);

  return (
    <>
      <primitive object={scene} />
      <Lights airframe={lamps} switches={switches} air={AIR} look={LOOK} />
    </>
  );
};

/** The fighter on its approach at dusk, every light on, the sun yours. */
const AtmosphereLights: FC = () => {
  const [sunDegrees, setSunDegrees] = useState(SUN_DEGREES);
  const [switches, setSwitches] = useState(ALL_ON);

  return (
    <AtmosphereStage
      sunElevationDegrees={sunDegrees}
      altitudeMeters={AIR.altitudeMeters}
      camera={[-26, 6, -20]}
      target={[0, -1, 0]}
      overlay={
        <Controls>
          <Range
            label={`sun ${sunDegrees}°`}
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
