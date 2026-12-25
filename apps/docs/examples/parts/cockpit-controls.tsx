import type { PilotInput } from "@aeronautic/flight-model";
import type { HudUnits } from "@aeronautic/hud";
import { type FC, type RefObject, useState } from "react";
import { Choice, Controls, Range, Toggle } from "../shared/controls";
import { type LookName, LOOKS } from "./hud-looks";
import { type StartName, STARTS } from "./starts";
import { Stick } from "./stick";

const UNITS = {
  "knots-feet": { label: "Knots and feet" },
  metric: { label: "km/h and metres" },
} satisfies Record<HudUnits, { label: string }>;

/** What the example is set to. */
export type CockpitSettings = {
  start: StartName;
  units: HudUnits;
  look: LookName;

  /** The HUD's light, cd/m² */
  brightness: number;
};

/** The levers and the stick, and what the HUD's numbers are in. */
export const CockpitControls: FC<{
  pilot: RefObject<Partial<PilotInput>>;
  settings: CockpitSettings;
  onChange: (next: Partial<CockpitSettings>) => void;
}> = ({ pilot, settings, onChange }) => {
  const [throttle, setThrottle] = useState(STARTS[settings.start].throttle);
  const [isGearDown, setGearDown] = useState(false);

  const throttleTo = (value: number) => {
    setThrottle(value);
    pilot.current.throttle = value;
  };

  return (
    <Controls>
      <Choice
        label="start"
        table={STARTS}
        value={settings.start}
        onChange={(start) => {
          onChange({ start });
          throttleTo(STARTS[start].throttle);
        }}
      />
      <Range
        label="throttle"
        min={0}
        max={1.1}
        value={throttle}
        onChange={throttleTo}
      />
      <Toggle
        label="landing gear"
        value={isGearDown}
        onChange={(isDown) => {
          setGearDown(isDown);
          pilot.current.gear = isDown ? 1 : 0;
        }}
      />
      <Choice
        label="HUD"
        table={LOOKS}
        value={settings.look}
        onChange={(look) => onChange({ look })}
      />
      <Range
        label="HUD brightness"
        unit=" cd/m²"
        min={0}
        max={24_000}
        step={100}
        value={settings.brightness}
        onChange={(brightness) => onChange({ brightness })}
      />
      <Choice
        label="units"
        table={UNITS}
        value={settings.units}
        onChange={(units) => onChange({ units })}
      />
      <Stick pilot={pilot} />
    </Controls>
  );
};
