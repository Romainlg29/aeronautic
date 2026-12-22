import type { LightsSwitches } from "@aeronautic/lights";
import type { FC } from "react";
import {
  Choice,
  Controls,
  Range,
  Toggle,
  VisibilityRange,
} from "../shared/controls";

const GEAR = { down: { label: "Down" }, up: { label: "Up" } };

export const ALL_ON: LightsSwitches = {
  navigation: true,
  anticollision: true,
  landing: true,
  taxi: true,
};

const SWITCHES: [keyof LightsSwitches, string][] = [
  ["navigation", "position"],
  ["anticollision", "strobes"],
  ["landing", "landing"],
  ["taxi", "taxi"],
];

/** A switch for each kind of light. */
export const Switches: FC<{
  switches: LightsSwitches;
  onChange: (switches: LightsSwitches) => void;
}> = ({ switches, onChange }) =>
  SWITCHES.map(([key, label]) => (
    <Toggle
      key={key}
      label={label}
      value={switches[key]}
      onChange={(on) => onChange({ ...switches, [key]: on })}
    />
  ));

export type LightsSettings = {
  gear: keyof typeof GEAR;
  switches: LightsSwitches;
  visibilityMeters: number;
  ev100: number;
};

/** On the apron at night, every light on, in a light mist. */
export const START_SETTINGS: LightsSettings = {
  gear: "down",
  switches: ALL_ON,
  visibilityMeters: 4000,
  ev100: 3,
};

/** The gear, the switches, the mist and the exposure. */
export const LightsControls: FC<{
  settings: LightsSettings;
  change: (next: Partial<LightsSettings>) => void;
}> = ({ settings, change }) => (
  <Controls>
    <Choice
      label="gear"
      table={GEAR}
      value={settings.gear}
      onChange={(gear) => change({ gear })}
    />
    <Switches
      switches={settings.switches}
      onChange={(switches) => change({ switches })}
    />
    <VisibilityRange
      meters={settings.visibilityMeters}
      onChange={(visibilityMeters) => change({ visibilityMeters })}
    />
    <Range
      label={`exposure EV ${settings.ev100.toFixed(1)}`}
      min={-2}
      max={8}
      step={0.1}
      value={settings.ev100}
      onChange={(ev100) => change({ ev100 })}
    />
  </Controls>
);
