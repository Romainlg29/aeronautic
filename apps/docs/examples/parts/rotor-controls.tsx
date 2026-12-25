import type { FC } from "react";
import { Choice, Controls, Range } from "../shared/controls";
import { written } from "../shared/readout";
import { GROUNDS, type RotorChoices, VIEWS } from "./rotor-settings";

type ControlsProps = {
  settings: RotorChoices;
  change: (next: Partial<RotorChoices>) => void;
};

/** How fast it turns, in what air, and how it is filmed. */
const RotorRanges: FC<ControlsProps> = ({ settings, change }) => (
  <>
    <Range
      label="rotor speed"
      reading={written.percent(settings.rotorShare)}
      min={0}
      max={1}
      value={settings.rotorShare}
      onChange={(rotorShare) => change({ rotorShare })}
    />
    <Range
      label="humidity"
      reading={written.percent(settings.humidity)}
      min={0.3}
      max={1}
      value={settings.humidity}
      onChange={(humidity) => change({ humidity })}
    />
    <Range
      label="shutter"
      reading={`1/${settings.shutter} s`}
      min={24}
      max={2000}
      step={8}
      value={settings.shutter}
      onChange={(shutter) => change({ shutter })}
    />
  </>
);

/** The ground, the hover, the rotor and the camera. */
export const RotorControls: FC<ControlsProps> = ({ settings, change }) => (
  <Controls>
    <Choice
      label="view"
      table={VIEWS}
      value={settings.view}
      onChange={(view) => change({ view })}
    />
    <Choice
      label="surface"
      table={GROUNDS}
      value={settings.surface}
      onChange={(surface) => change({ surface })}
    />
    <Range
      label="wheels over the ground"
      unit=" m"
      min={0}
      max={150}
      step={0.5}
      value={settings.heightMeters}
      onChange={(heightMeters) => change({ heightMeters })}
    />
    <Range
      label="airspeed"
      unit=" m/s"
      min={0}
      max={40}
      step={1}
      value={settings.airspeedMetersPerSecond}
      onChange={(airspeedMetersPerSecond) =>
        change({ airspeedMetersPerSecond })
      }
    />
    <RotorRanges settings={settings} change={change} />
  </Controls>
);
