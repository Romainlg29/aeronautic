import { useInstance } from "@aeronautic/core/react";
import {
  EngineSound,
  EngineSoundPropeller,
} from "@aeronautic/engine-sound/react";
import { Rotor, RotorBlades, type RotorHandle } from "@aeronautic/rotor/react";
import { type FC, useMemo, useRef } from "react";
import { useFlownBlades } from "./flown-blades";
import { type FlownProps, FlownOnRunway } from "./flown-on-runway";
import {
  buildLightAircraft,
  flyLightAircraft,
  PROPELLER,
} from "./light-aircraft";
import { RUNWAY_STARTS } from "./runway-starts";

/** Its origin stands 1.3 m up. */
const CRASHED_METERS = 0.6;

const { at, radiusMeters, blades, chordMeters, twistRadians } = PROPELLER;

/** A four-seater on a runway, its propeller drawn and heard as it is flown. */
export const FlownLightAircraft: FC<FlownProps & { volume: number }> = ({
  pilot,
  model,
  volume,
}) => {
  const scene = useInstance(buildLightAircraft, []);
  const aircraft = useMemo(() => flyLightAircraft(scene), [scene]);
  const propeller = useRef<RotorHandle>(null);
  const flown = useFlownBlades(model, 0, propeller);

  return (
    <FlownOnRunway
      pilot={pilot}
      model={model}
      aircraft={aircraft}
      start={RUNWAY_STARTS.runway.place}
      crashedMeters={CRASHED_METERS}
    >
      <primitive object={scene} />
      <Rotor
        ref={propeller}
        position={[at[0], at[1], at[2]]}
        up={[0, 0, -1]}
        forward={[0, 1, 0]}
        radiusMeters={radiusMeters}
        blades={blades}
        chordMeters={chordMeters}
        twistRadians={twistRadians}
        rootMeters={0.12}
        coningRadians={0}
      >
        <RotorBlades />
      </Rotor>
      <EngineSound volume={volume} fullScaleDecibels={115}>
        <EngineSoundPropeller
          position={[at[0], at[1], at[2]]}
          radiusMeters={radiusMeters}
          blades={blades}
          rotorSpeedRadiansPerSecond={() => flown.rotorSpeedRadiansPerSecond}
          thrustNewtons={() => flown.thrustNewtons}
          shaftPowerWatts={() => flown.shaftPowerWatts}
        />
      </EngineSound>
    </FlownOnRunway>
  );
};
