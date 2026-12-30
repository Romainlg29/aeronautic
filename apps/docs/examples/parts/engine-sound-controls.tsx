import type { FC } from "react";
import {
  Choice,
  Controls,
  FlightRange,
  Range,
  Toggle,
} from "../shared/controls";
import { flyAtMach } from "../shared/flights";
import { VIEWS, type View } from "./pass-by";

export type EngineSoundChoices = {
  view: View;
  volume: number;
  isBayOpen: boolean;
};

export const START_SETTINGS: EngineSoundChoices = {
  view: "past",
  volume: 1,
  isBayOpen: false,
};

/** Where it is heard from, how loud, how it flies and what is out. */
export const EngineSoundControls: FC<{
  settings: EngineSoundChoices;
  change: (next: Partial<EngineSoundChoices>) => void;
}> = ({ settings, change }) => (
  <Controls>
    <Choice
      label="heard"
      table={VIEWS}
      value={settings.view}
      onChange={(view) => change({ view })}
    />
    <FlightRange
      label="throttle"
      min={0}
      max={1.1}
      start={1}
      write={(flight, throttle) => flight.set({ throttle })}
    />
    <FlightRange
      label="Mach"
      min={0.2}
      max={1.4}
      start={0.7}
      write={flyAtMach}
    />
    <FlightRange
      label="gear"
      min={0}
      max={1}
      start={0}
      write={(flight, gear) => flight.set({ gear })}
    />
    <Toggle
      label="weapon bay"
      value={settings.isBayOpen}
      onChange={(isBayOpen) => change({ isBayOpen })}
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
