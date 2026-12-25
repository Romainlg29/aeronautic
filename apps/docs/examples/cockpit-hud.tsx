import type { PilotInput } from "@aeronautic/flight-model";
import { type FC, useRef } from "react";
import {
  CockpitControls,
  type CockpitSettings,
} from "./parts/cockpit-controls";
import { CockpitFighter } from "./parts/cockpit-fighter";
import { useSettings } from "./shared/controls";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

// The fighter from the pilot's seat. The HUD lies on the world: its horizon is
// the horizon, and the small aircraft is where the fighter is going

/**
 * Twice what a HUD's tube gives: the tone map flattens what is near white, and
 * the strokes over a bright sky with it.
 */
const BRIGHTNESS = 16_000;

/** The docs' fighter, flown by its HUD. */
const CockpitHud: FC = () => {
  const flight = useNewFlight({ relativeHumidity: 0.5 });
  const pilot = useRef<Partial<PilotInput>>({});
  const [settings, change] = useSettings<CockpitSettings>({
    start: "fast",
    units: "knots-feet",
    look: "fighter",
    brightness: BRIGHTNESS,
  });

  return (
    <FlightStage
      flight={flight}
      fov={42}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <CockpitControls
            pilot={pilot}
            settings={settings}
            onChange={change}
          />
          <span className="example-note">
            Drag to look round, W A S D to fly
          </span>
        </>
      }
    >
      <CockpitFighter pilot={pilot} {...settings} />
    </FlightStage>
  );
};

export default CockpitHud;
