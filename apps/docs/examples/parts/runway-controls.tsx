import type { PilotInput } from "@aeronautic/flight-model";
import type { FC, RefObject } from "react";
import { Choice, Controls, Range, Toggle } from "../shared/controls";
import { RUNWAY_STARTS, type RunwayStartName } from "./runway-starts";
import { Stick } from "./stick";

export type RunwayChoices = {
  start: RunwayStartName;
  throttle: number;
  hasGear: boolean;
  isBraking: boolean;
  isWet: boolean;
};

/** Standing at the end of a dry runway. */
export const RUNWAY_CHOICES: RunwayChoices = {
  start: "runway",
  throttle: 0,
  hasGear: true,
  isBraking: false,
  isWet: false,
};

/** Where to start, and what the pilot has besides the stick. */
export const RunwayControls: FC<{
  pilot: RefObject<Partial<PilotInput>>;
  choices: RunwayChoices;
  change: (next: Partial<RunwayChoices>) => void;
}> = ({ pilot, choices, change }) => {
  const tell = (next: Partial<RunwayChoices>) => {
    const { throttle, hasGear, isBraking } = { ...choices, ...next };

    Object.assign(pilot.current, {
      throttle,
      gear: hasGear ? 1 : 0,
      brake: isBraking ? 1 : 0,
    });
    change(next);
  };

  return (
    <Controls>
      <Choice
        label="start"
        table={RUNWAY_STARTS}
        value={choices.start}
        onChange={(start) =>
          tell({
            start,
            throttle: RUNWAY_STARTS[start].throttle,
            hasGear: true,
            isBraking: false,
          })
        }
      />
      <Range
        label="throttle"
        min={0}
        max={1.1}
        value={choices.throttle}
        onChange={(throttle) => tell({ throttle })}
      />
      <Toggle
        label="gear"
        value={choices.hasGear}
        onChange={(hasGear) => tell({ hasGear })}
      />
      <Toggle
        label="brakes"
        value={choices.isBraking}
        onChange={(isBraking) => tell({ isBraking })}
      />
      <Toggle
        label="wet runway"
        value={choices.isWet}
        onChange={(isWet) => tell({ isWet })}
      />
      <Stick pilot={pilot} />
    </Controls>
  );
};
