import { Afterburner, AfterburnerBatch } from "@aeronautic/afterburner/react";
import { type FC, useState } from "react";
import { PLUME_EXPOSURE } from "./shared/atmosphere-units";
import { Controls, FlightRange, Range } from "./shared/controls";
import { FlightAtmosphereStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";
import { Nozzle } from "./shared/nozzle";

const START = {
  altitudeMeters: 3000,
  airspeedMetersPerSecond: 0,
  throttle: 1.1,
};

/**
 * A nozzle at full reheat under earthkit's sky, in the same light units as the
 * sky, the sun and the camera's meter, the sun and the altitude yours.
 */
const AtmospherePlume: FC = () => {
  const flight = useNewFlight(START);
  const [sunDegrees, setSunDegrees] = useState(30);

  return (
    <FlightAtmosphereStage
      flight={flight}
      sunElevationDegrees={sunDegrees}
      camera={[-14, 3, 2]}
      target={[0, 0, 6]}
      overlay={
        <Controls>
          <Range
            label="sun"
            reading={`${sunDegrees}°`}
            min={-2}
            max={90}
            step={0.5}
            value={sunDegrees}
            onChange={setSunDegrees}
          />
          <FlightRange
            label="altitude"
            unit=" m"
            min={50}
            max={15_000}
            step={50}
            start={START.altitudeMeters}
            write={(flown, altitudeMeters) => flown.set({ altitudeMeters })}
          />
          <FlightRange
            label="throttle"
            min={0}
            max={1.1}
            start={START.throttle}
            write={(flown, throttle) => flown.set({ throttle })}
          />
        </Controls>
      }
    >
      <Nozzle />
      {/* The plume in the atmosphere's units of light */}
      <AfterburnerBatch preset="afterburner" exposure={PLUME_EXPOSURE}>
        <Afterburner />
      </AfterburnerBatch>
    </FlightAtmosphereStage>
  );
};

export default AtmospherePlume;
