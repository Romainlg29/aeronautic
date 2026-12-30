import { type FC, useRef } from "react";
import {
  EngineSoundControls,
  START_SETTINGS,
} from "./parts/engine-sound-controls";
import { PassingFighter } from "./parts/passing-fighter";
import { Note, useSettings } from "./shared/controls";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

const START_FLIGHT = {
  altitudeMeters: 100,
  airspeedMetersPerSecond: 0.7 * 340,
  throttle: 1,
  gear: 0,
};

/** The docs' fighter, heard from the ground as it goes by, or alongside. */
const EngineSoundExample: FC = () => {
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
          <EngineSoundControls settings={settings} change={change} />
          <Note line={line}>Click anywhere to hear it</Note>
        </>
      }
    >
      <PassingFighter
        key={settings.view}
        view={settings.view}
        volume={settings.volume}
        isBayOpen={settings.isBayOpen}
        line={line}
      />
    </FlightStage>
  );
};

export default EngineSoundExample;
