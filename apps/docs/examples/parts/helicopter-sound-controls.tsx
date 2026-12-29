import type { FC } from "react";
import { Choice, Controls, FlightRange, Range } from "../shared/controls";
import { VIEWS, type View } from "./pass-by";

export type HelicopterSoundChoices = {
  view: View;
  volume: number;

  /** How fast the rotors turn, over their speed in flight */
  rotorShare: number;
};

export const START_SETTINGS: HelicopterSoundChoices = {
  view: "past",
  volume: 1,
  rotorShare: 1,
};

/** Where it is heard from, how loud, its speed and its rotors'. */
export const HelicopterSoundControls: FC<{
  settings: HelicopterSoundChoices;
  change: (next: Partial<HelicopterSoundChoices>) => void;
}> = ({ settings, change }) => (
  <Controls>
    <Choice
      label="heard"
      table={VIEWS}
      value={settings.view}
      onChange={(view) => change({ view })}
    />
    <FlightRange
      label="speed"
      min={20}
      max={80}
      step={1}
      unit=" m/s"
      start={60}
      write={(flight, airspeedMetersPerSecond) =>
        flight.set({ airspeedMetersPerSecond })
      }
    />
    <Range
      label="rotor speed"
      min={0}
      max={1.1}
      value={settings.rotorShare}
      onChange={(rotorShare) => change({ rotorShare })}
    />
    <Range
      label="volume"
      min={0}
      max={1}
      value={settings.volume}
      onChange={(volume) => change({ volume })}
    />
  </Controls>
);
