import type { MissilePropellantName } from "@aeronautic/contrails";
import type { FC } from "react";
import { Choice, Controls, Range } from "../shared/controls";
import { written } from "../shared/readout";

const PROPELLANTS: Record<MissilePropellantName, { label: string }> = {
  aluminized: { label: "Aluminized" },
  reducedSmoke: { label: "Reduced smoke" },
  minimumSmoke: { label: "Minimum smoke" },
};

export type MissileChoices = {
  propellant: MissilePropellantName;
  altitudeMeters: number;
  relativeHumidity: number;
};

export const START_SETTINGS: MissileChoices = {
  propellant: "aluminized",
  altitudeMeters: 5000,
  relativeHumidity: 0.6,
};

/** The launch button, what the next motor burns, and the day. */
export const MissileControls: FC<{
  settings: MissileChoices;
  change: (next: Partial<MissileChoices>) => void;
  launch: () => void;
}> = ({ settings, change, launch }) => (
  <Controls>
    <button type="button" onClick={launch}>
      Launch
    </button>
    <Choice
      label="propellant"
      table={PROPELLANTS}
      value={settings.propellant}
      onChange={(propellant) => change({ propellant })}
    />
    <Range
      label="altitude"
      reading={`${(settings.altitudeMeters / 1000).toFixed(1)} km`}
      min={0}
      max={13_000}
      step={100}
      value={settings.altitudeMeters}
      onChange={(altitudeMeters) => change({ altitudeMeters })}
    />
    <Range
      label="humidity"
      reading={written.percent(settings.relativeHumidity)}
      min={0}
      max={1}
      value={settings.relativeHumidity}
      onChange={(relativeHumidity) => change({ relativeHumidity })}
    />
  </Controls>
);
