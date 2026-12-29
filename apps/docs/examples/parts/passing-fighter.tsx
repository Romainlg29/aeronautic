import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import type { HeardBoom } from "@aeronautic/engine-sound";
import {
  EngineSound,
  EngineSoundBoom,
  EngineSoundNozzle,
  type EngineSoundHandle,
} from "@aeronautic/engine-sound/react";
import { type FC, type RefObject, useRef } from "react";
import { Exhaust } from "../shared/exhaust";
import { useFlyingFighter } from "../shared/fighter";
import { useFighterFlightData } from "../shared/fighter-flight-data";
import { useReadout } from "../shared/readout";
import { describeSound, PassBy, type View } from "./pass-by";

/** It comes from here, passes eighty metres off and goes as far again. */
const PASS = { startMeters: 1200, offMeters: 80, heightMeters: 30 };

/** What is heard, in words, and the boom once it has come. */
const describe = (sound: EngineSoundHandle, boom: HeardBoom | null) => {
  const heard = describeSound(sound);

  return boom && sound.state.isPlaying && sound.delaySeconds >= 0
    ? `${heard} · sonic boom, ${boom.overpressurePascals.toFixed(0)} Pa`
    : heard;
};

/** The fighter, its two engines heard where the camera is. */
export const PassingFighter: FC<{
  view: View;
  volume: number;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ view, volume, line }) => {
  const { scene, animations } = useFlyingFighter();
  const flightData = useFighterFlightData();
  const sound = useRef<EngineSoundHandle>(null);
  const boom = useRef<HeardBoom>(null);

  useReadout(line, () =>
    sound.current ? describe(sound.current, boom.current) : undefined,
  );

  return (
    <PassBy
      view={view}
      pass={PASS}
      onAgain={() => {
        sound.current?.reset();
        boom.current = null;
      }}
    >
      <primitive object={scene} />
      {/* The model's own two exhausts, at each engine's throttle */}
      <EngineSound ref={sound} volume={volume}>
        <Airframe object={scene} animations={animations}>
          <AirframeDefaults>
            <Exhaust />
            <EngineSoundNozzle />
          </AirframeDefaults>
        </Airframe>
        {/* Its own boom, from the shape the flight-capture command found */}
        <EngineSoundBoom
          shape={flightData.boom}
          massKilograms={20_000}
          onBoom={(heard) => {
            boom.current = heard;
          }}
        />
      </EngineSound>
    </PassBy>
  );
};
