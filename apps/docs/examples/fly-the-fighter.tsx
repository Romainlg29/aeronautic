import type { PilotInput } from "@aeronautic/flight-model";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import { type FC, useRef, useState } from "react";
import { FlightReadout } from "./parts/flight-readout";
import { FlownFighter } from "./parts/flown-fighter";
import { type StartName, STARTS } from "./parts/starts";
import { Stick } from "./parts/stick";
import { Choice, Controls, Range, Toggle } from "./shared/controls";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

// The fighter, flown: its wing, fins and control surfaces measured off the
// model, its thrust from the engine its plumes are drawn from, stepped in a
// worker. Everything on it reads the flight the model writes

/** The docs' fighter, to fly. */
const FlyTheFighter: FC = () => {
  const flight = useNewFlight({ relativeHumidity: 0.85 });
  const pilot = useRef<Partial<PilotInput>>({});
  const model = useRef<FlightModelHandle>(null);
  const [start, setStart] = useState<StartName>("fast");
  const [throttle, setThrottle] = useState(STARTS.fast.throttle);
  const [isVectoring, setVectoring] = useState(true);
  const [gusts, setGusts] = useState(0);

  const throttleTo = (value: number) => {
    setThrottle(value);
    pilot.current.throttle = value;
  };

  return (
    <FlightStage
      flight={flight}
      camera={[-14, 1507, 24]}
      target={[0, 1500, 0]}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <Controls>
            <Choice
              label="start"
              table={STARTS}
              value={start}
              onChange={(next) => {
                setStart(next);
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
              onChange={setGusts}
            />
            <Toggle
              label="thrust vectoring"
              value={isVectoring}
              onChange={setVectoring}
            />
            <Stick pilot={pilot} />
          </Controls>
          <FlightReadout model={model} />
        </>
      }
    >
      <FlownFighter
        pilot={pilot}
        model={model}
        start={start}
        isVectoring={isVectoring}
        gustMetersPerSecond={gusts}
      />
    </FlightStage>
  );
};

export default FlyTheFighter;
