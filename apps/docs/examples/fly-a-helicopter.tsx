import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import type { FC } from "react";
import { BladeFlight, describeFlight } from "./parts/blade-flight";
import { FlownHelicopter } from "./parts/flown-helicopter";

const ROTOR_SPEED = 27;

const rotor = { rotorSpeedRadiansPerSecond: 0, shaftPowerWatts: 0 };
const tailRotor = { shaftPowerWatts: 0 };

/** How it flies, how fast its rotor turns, and what that takes. */
const describe = (model: FlightModelHandle) => {
  model.writeBlades(rotor, 0);
  model.writeBlades(tailRotor, 1);

  const share = rotor.rotorSpeedRadiansPerSecond / ROTOR_SPEED;
  const watts = rotor.shaftPowerWatts + tailRotor.shaftPowerWatts;

  return [
    describeFlight(model, 1.7),
    `rotor ${Math.round(share * 100)} %`,
    `${Math.round(Math.max(watts, 0) / 10_000) * 10} kW`,
  ].join(" · ");
};

/** A helicopter lifted off, hovered and flown away. */
const FlyAHelicopter: FC = () => (
  <BladeFlight
    throttleLabel="lever"
    camera={[-28, 8, 15]}
    target={[0, 1.7, 0]}
    describe={describe}
  >
    {(flown) => <FlownHelicopter {...flown} />}
  </BladeFlight>
);

export default FlyAHelicopter;
