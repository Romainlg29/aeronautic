import type { FC } from "react";
import { Choice, Controls, FlightRange } from "../shared/controls";
import { flyAtMach } from "../shared/flights";
import { type DaylightName, DAYLIGHTS } from "./daylight";

/** By their names in the captured files. */
const STATES = {
  clean: { label: "Clean" },
  "bay open": { label: "Weapon bay open" },
};

const SEEKERS = {
  SWIR: { label: "1.9 to 2.9 µm" },
  MWIR: { label: "3 to 5 µm" },
  LWIR: { label: "8 to 12 µm" },
};

export type SignatureSettings = {
  state: keyof typeof STATES;
  seeker: keyof typeof SEEKERS;
  daylight: DaylightName;
};

export const START_SETTINGS: SignatureSettings = {
  state: "clean",
  seeker: "MWIR",
  daylight: "clear",
};

const START_MACH = 0.9;
const START_THROTTLE = 1;

/** Fast and high, on full dry thrust. The speed of sound there is 320.5 m/s. */
export const START_FLIGHT = {
  altitudeMeters: 5000,
  airspeedMetersPerSecond: START_MACH * 320.5,
  throttle: START_THROTTLE,
};

/** The bay, what the seeker sees, the light, and how the fighter flies. */
export const SignatureControls: FC<{
  settings: SignatureSettings;
  change: (next: Partial<SignatureSettings>) => void;
}> = ({ settings, change }) => (
  <Controls>
    <Choice
      label="aircraft"
      table={STATES}
      value={settings.state}
      onChange={(state) => change({ state })}
    />
    <Choice
      label="seeker"
      table={SEEKERS}
      value={settings.seeker}
      onChange={(seeker) => change({ seeker })}
    />
    <Choice
      label="light"
      table={DAYLIGHTS}
      value={settings.daylight}
      onChange={(daylight) => change({ daylight })}
    />
    <FlightRange
      label="throttle"
      min={0}
      max={1.1}
      start={START_THROTTLE}
      write={(flight, throttle) => flight.set({ throttle })}
    />
    <FlightRange
      label="Mach"
      min={0.4}
      max={1.8}
      start={START_MACH}
      write={flyAtMach}
    />
  </Controls>
);
