import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import type { FC } from "react";
import { BladeFlight, describeFlight } from "./parts/blade-flight";
import { FlownLightAircraft } from "./parts/flown-light-aircraft";

const TURNS_A_MINUTE = 60 / (2 * Math.PI);
const DEGREES = 180 / Math.PI;

const blades = {
  rotorSpeedRadiansPerSecond: 0,
  bladePitchRadians: 0,
  thrustNewtons: 0,
  shaftPowerWatts: 0,
};

/** How it flies, and what its propeller does for it. */
const describe = (model: FlightModelHandle) => {
  model.writeBlades(blades, 0);

  const turns = blades.rotorSpeedRadiansPerSecond * TURNS_A_MINUTE;

  return [
    describeFlight(model, 1.3),
    `${Math.round(turns / 10) * 10} rpm, blades at ${(blades.bladePitchRadians * DEGREES).toFixed(0)}°`,
    `pulls ${(blades.thrustNewtons / 1000).toFixed(1)} kN for ${Math.round(blades.shaftPowerWatts / 1000)} kW`,
  ].join(" · ");
};

/** A four-seater taken off and flown, pulled by its propeller. */
const FlyAPropellerAircraft: FC = () => (
  <BladeFlight
    throttleLabel="throttle"
    camera={[-10, 3, 2792]}
    target={[0, 1.3, 2800]}
    describe={describe}
  >
    {(flown) => <FlownLightAircraft {...flown} />}
  </BladeFlight>
);

export default FlyAPropellerAircraft;
