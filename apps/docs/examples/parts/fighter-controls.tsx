import type { PilotInput } from "@aeronautic/flight-model";
import { type FC, type RefObject, useState } from "react";
import { Choice, Controls, Range, Toggle } from "../shared/controls";
import { type StartName, STARTS } from "./starts";
import { Stick } from "./stick";

/** How the fighter starts, its throttle, the air it is in and its stick */
export const FighterControls: FC<{
  pilot: RefObject<Partial<PilotInput>>;
  start: StartName;
  onStart: (start: StartName) => void;
  isVectoring: boolean;
  onVectoring: (isVectoring: boolean) => void;
  gusts: number;
  onGusts: (gusts: number) => void;
}> = ({ pilot, start, onStart, isVectoring, onVectoring, gusts, onGusts }) => {
  const [throttle, setThrottle] = useState(STARTS[start].throttle);

  const throttleTo = (value: number) => {
    setThrottle(value);
    pilot.current.throttle = value;
  };

  return (
    <Controls>
      <Choice
        label="start"
        table={STARTS}
        value={start}
        onChange={(next) => {
          onStart(next);
          throttleTo(STARTS[next].throttle);
        }}
      />
      <Range
        label="throttle"
        min={0}
        max={1.1}
        value={throttle}
        onChange={throttleTo}
      />
      <Range
        label="gusts"
        unit=" m/s"
        min={0}
        max={2.5}
        step={0.1}
        value={gusts}
        onChange={onGusts}
      />
      <Toggle
        label="thrust vectoring"
        value={isVectoring}
        onChange={onVectoring}
      />
      <Stick pilot={pilot} />
    </Controls>
  );
};
