import type { PilotInput } from "@aeronautic/flight-model";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import { type FC, useRef, useState } from "react";
import { FighterControls } from "./parts/fighter-controls";
import { FlightReadout } from "./parts/flight-readout";
import { FlownFighter } from "./parts/flown-fighter";
import type { StartName } from "./parts/starts";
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
  const [isVectoring, setVectoring] = useState(true);
  const [gusts, setGusts] = useState(0);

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
          <FighterControls
            pilot={pilot}
            start={start}
            onStart={setStart}
            isVectoring={isVectoring}
            onVectoring={setVectoring}
            gusts={gusts}
            onGusts={setGusts}
          />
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
