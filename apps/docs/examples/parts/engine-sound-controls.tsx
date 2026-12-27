import type { FC } from "react";
import { Choice, Controls, FlightRange, Range } from "../shared/controls";
import { flyAtMach } from "../shared/flights";

/** Where it is heard from. */
const VIEWS = {
  past: { label: "Flying past" },
  alongside: { label: "Alongside" },
} as const;

export type View = keyof typeof VIEWS;

export type EngineSoundChoices = { view: View; volume: number };

export const START_SETTINGS: EngineSoundChoices = { view: "past", volume: 1 };

/** Where it is heard from, how loud, and the flight's throttle and speed. */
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
    <Range
      label="volume"
      min={0}
      max={1}
      value={settings.volume}
      onChange={(volume) => change({ volume })}
    />
  </Controls>
);
