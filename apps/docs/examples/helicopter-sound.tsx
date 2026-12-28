import { type FC, useRef } from "react";
import {
  HelicopterSoundControls,
  START_SETTINGS,
} from "./parts/helicopter-sound-controls";
import { PassingHelicopter } from "./parts/passing-helicopter";
import { Note, useSettings } from "./shared/controls";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

const START_FLIGHT = { altitudeMeters: 40, airspeedMetersPerSecond: 60 };

/** A helicopter's rotors, heard from the ground as it goes by, or alongside. */
const HelicopterSoundExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const flight = useNewFlight(START_FLIGHT);
  const line = useRef<HTMLSpanElement>(null);

  return (
    <FlightStage
      flight={flight}
      camera={[-14, 4, 26]}
      target={[0, 0, 0]}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <HelicopterSoundControls settings={settings} change={change} />
          <Note line={line}>Click anywhere to hear it</Note>
        </>
      }
    >
      <PassingHelicopter key={settings.view} settings={settings} line={line} />
    </FlightStage>
  );
};

export default HelicopterSoundExample;
