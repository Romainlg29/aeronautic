import { Afterburner } from "@aeronautic/afterburner/react";
import { type FC, useState } from "react";
import { Controls, Range } from "./shared/controls";
import { Nozzle } from "./shared/nozzle";
import { Stage } from "./shared/stage";

/** One engine at a throttle you choose. */
const BasicJet: FC = () => {
  const [throttle, setThrottle] = useState(1.1);

  return (
    <Stage
      overlay={
        <Controls>
          <Range
            label="throttle"
            reading={throttle.toFixed(2)}
            min={0}
            max={1.1}
            value={throttle}
            onChange={setThrottle}
          />
        </Controls>
      }
    >
      <Nozzle />
      <Afterburner preset="afterburner" throttle={throttle} />
    </Stage>
  );
};

export default BasicJet;
