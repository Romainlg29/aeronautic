import {
  type CameraShake,
  degreesToRadians,
  type Flight,
  STANDARD_GRAVITY,
} from "@aeronautic/core";
import type { FC, RefObject } from "react";
import { Controls, FlightRange, Range } from "../shared/controls";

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

type ShakeControlsProps = {
  shake: RefObject<CameraShake | null>;
  gusts: number;
  onGusts: (metersPerSecond: number) => void;
  strength: number;
  onStrength: (strength: number) => void;
};

/** The jolts, how rough the air is, how hard it pulls, and how much shows. */
export const ShakeControls: FC<ShakeControlsProps> = ({
  shake,
  gusts,
  onGusts,
  strength,
  onStrength,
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
    <Range
      label="gusts"
      unit=" m/s"
      min={0}
      max={3}
      step={0.1}
      value={gusts}
      onChange={onGusts}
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
      value={strength}
      onChange={onStrength}
    />
  </Controls>
);
