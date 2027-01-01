import { EngineSound, EngineSoundRotor } from "@aeronautic/engine-sound/react";
import { createHelicopter, type Placed } from "@aeronautic/flight-model";
import type { RotorHandle } from "@aeronautic/rotor/react";
import { type FC, useRef } from "react";
import { useFlownBlades } from "./flown-blades";
import { type FlownProps, FlownOnRunway } from "./flown-on-runway";
import { Helicopter } from "./helicopter";
import { HUB_METERS, START_SETTINGS } from "./rotor-settings";

/** Its rotors, as the flight model and their sound take them. */
const ROTOR = { radiusMeters: 8.18, blades: 4, chordMeters: 0.53 } as const;
const TAIL_ROTOR = {
  radiusMeters: 1.68,
  blades: 4,
  chordMeters: 0.25,
} as const;
const ROTOR_AT = [0, HUB_METERS, 0] as const;
const TAIL_ROTOR_AT = [0.35, 3.9, 9.8] as const;

const MASS_KILOGRAMS = 7500;

/** A UH-60's numbers. The model's origin is on the ground, under its mass. */
const HELICOPTER = createHelicopter({
  massKilograms: MASS_KILOGRAMS,
  centreOfMass: [0, 1.7, 0.1],
  maxPowerWatts: 2_100_000,
  dragAreaSquareMeters: 3.3,
  rotor: {
    ...ROTOR,
    at: [0, HUB_METERS, 0],
    twistRadians: 0.31,
    rotorSpeedRadiansPerSecond: 27,
  },
  tailRotor: {
    ...TAIL_ROTOR,
    at: [...TAIL_ROTOR_AT],
    twistRadians: 0.31,
    rotorSpeedRadiansPerSecond: 124,
  },
  wheels: [
    { at: [-1.35, 0.35, -1.6], radiusMeters: 0.35, hasBrake: true },
    { at: [1.35, 0.35, -1.6], radiusMeters: 0.35, hasBrake: true },
    { at: [0, 0.25, 8], radiusMeters: 0.25, hasBrake: false },
  ],
});

const START: Placed = { position: [0, 0, 0], isOnGround: true };

/** Its wheels are at its origin: they give this much and no more. */
const CRASHED_METERS = -0.6;

const DRAWN = { ...START_SETTINGS, heightMeters: 0 };

/** A helicopter on a dusty runway, its rotors drawn and heard as flown. */
export const FlownHelicopter: FC<FlownProps & { volume: number }> = ({
  pilot,
  model,
  volume,
}) => {
  const rotor = useRef<RotorHandle>(null);
  const tailRotor = useRef<RotorHandle>(null);
  const flown = useFlownBlades(model, 0, rotor);
  const flownTail = useFlownBlades(model, 1, tailRotor);

  return (
    <FlownOnRunway
      pilot={pilot}
      model={model}
      aircraft={HELICOPTER}
      start={START}
      crashedMeters={CRASHED_METERS}
    >
      <Helicopter settings={DRAWN} rotor={rotor} tailRotor={tailRotor} />
      <EngineSound volume={volume} fullScaleDecibels={115}>
        <EngineSoundRotor
          {...ROTOR}
          position={[...ROTOR_AT]}
          massKilograms={MASS_KILOGRAMS}
          rotorSpeedRadiansPerSecond={() => flown.rotorSpeedRadiansPerSecond}
        />
        <EngineSoundRotor
          {...TAIL_ROTOR}
          position={[...TAIL_ROTOR_AT]}
          up={[1, 0, 0]}
          massKilograms={400}
          rotorSpeedRadiansPerSecond={() =>
            flownTail.rotorSpeedRadiansPerSecond
          }
        />
      </EngineSound>
    </FlownOnRunway>
  );
};
