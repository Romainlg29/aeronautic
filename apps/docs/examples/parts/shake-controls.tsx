import {
  type CameraShake,
  degreesToRadians,
  type Flight,
  STANDARD_GRAVITY,
} from "@aeronautic/core";
import type { FC, RefObject } from "react";
import { Choice, Controls, FlightRange, Range } from "../shared/controls";

const LIFT_SLOPE = 4;
const WING_LOADING = 400;
const MOST_LOAD = 9;

/** Pulls to an angle of attack, and to the g its lift makes there. */
const pullTo = (flight: Flight, degrees: number) => {
  const angleOfAttackRadians = degreesToRadians(degrees);
  const lift =
    flight.values.dynamicPressurePascals * LIFT_SLOPE * angleOfAttackRadians;

  flight.set({
    angleOfAttackRadians,
    pitch: degrees / 20,
    loadFactor: Math.min(lift / (WING_LOADING * STANDARD_GRAVITY), MOST_LOAD),
  });
};

/** Whose lift a gust shakes: a textbook's, or the one captured. */
const WINGS = {
  middling: { label: "A middling one" },
  captured: { label: "The fighter's own, captured" },
};

export type ShakeSettings = {
  wing: keyof typeof WINGS;
  gusts: number;
  strength: number;
};

export const START_SETTINGS: ShakeSettings = {
  wing: "captured",
  gusts: 1.5,
  strength: 1,
};

/** In metres per second: Mach 0.6 near the ground. */
export const START_AIRSPEED = 200;

type ShakeControlsProps = {
  shake: RefObject<CameraShake | null>;
  settings: ShakeSettings;
  change: (next: Partial<ShakeSettings>) => void;
};

/** The jolts, the wing, how fast and how rough it is, and how much shows. */
export const ShakeControls: FC<ShakeControlsProps> = ({
  shake,
  settings,
  change,
}) => (
  <Controls>
    <button
      type="button"
      onClick={() => shake.current?.jolt([0, 1.5, 0], 0.15)}
    >
      Touch down
    </button>
    <button type="button" onClick={() => shake.current?.jolt([0.6, 0.2, 0.3])}>
      Blast on the left
    </button>
    <Choice
      label="wing"
      table={WINGS}
      value={settings.wing}
      onChange={(wing) => change({ wing })}
    />
    <FlightRange
      label="airspeed"
      unit=" m/s"
      min={100}
      max={320}
      step={10}
      start={START_AIRSPEED}
      write={(flight, airspeedMetersPerSecond) =>
        flight.set({ airspeedMetersPerSecond })
      }
    />
    <Range
      label="gusts"
      unit=" m/s"
      min={0}
      max={3}
      step={0.1}
      value={settings.gusts}
      onChange={(gusts) => change({ gusts })}
    />
    <FlightRange
      label="angle of attack"
      unit="°"
      min={0}
      max={20}
      step={0.5}
      start={0}
      write={pullTo}
    />
    <Range
      label="strength"
      min={0}
      max={2}
      value={settings.strength}
      onChange={(strength) => change({ strength })}
    />
  </Controls>
);
