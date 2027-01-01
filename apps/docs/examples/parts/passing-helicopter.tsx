import {
  EngineSound,
  EngineSoundRotor,
  type EngineSoundHandle,
} from "@aeronautic/engine-sound/react";
import type { RotorHandle } from "@aeronautic/rotor/react";
import { type FC, type RefObject, useRef } from "react";
import { useReadout } from "../shared/readout";
import { Helicopter } from "./helicopter";
import type { HelicopterSoundChoices } from "./helicopter-sound-controls";
import { describeSound, PassBy } from "./pass-by";
import { HUB_METERS, START_SETTINGS } from "./rotor-settings";

/** It comes from here, passes sixty metres off and goes as far again. */
const PASS = { startMeters: 600, offMeters: 60, heightMeters: 40 };

/** The helicopter, its two rotors heard where the camera is. */
export const PassingHelicopter: FC<{
  settings: HelicopterSoundChoices;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ settings, line }) => {
  const { view, volume, rotorShare } = settings;
  const sound = useRef<EngineSoundHandle>(null);
  const rotor = useRef<RotorHandle>(null);

  useReadout(line, () =>
    sound.current ? describeSound(sound.current) : undefined,
  );

  return (
    <PassBy view={view} pass={PASS} onAgain={() => sound.current?.reset()}>
      <Helicopter
        settings={{ ...START_SETTINGS, heightMeters: 0, rotorShare }}
        rotor={rotor}
      />
      {/* The names and the numbers its rotors are drawn by */}
      <EngineSound ref={sound} volume={volume} fullScaleDecibels={115}>
        <EngineSoundRotor
          position={[0, HUB_METERS, 0]}
          radiusMeters={8.18}
          blades={4}
          chordMeters={0.53}
          massKilograms={8000}
          rotorSpeedRadiansPerSecond={27 * rotorShare}
        />
        <EngineSoundRotor
          position={[0.35, 3.9, 9.8]}
          up={[1, 0, 0]}
          radiusMeters={1.68}
          blades={4}
          chordMeters={0.25}
          massKilograms={400}
          rotorSpeedRadiansPerSecond={124 * rotorShare}
        />
      </EngineSound>
    </PassBy>
  );
};
