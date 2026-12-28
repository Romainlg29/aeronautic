import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { radiansToDegrees } from "@aeronautic/core";
import { useFlight } from "@aeronautic/core/react";
import type { HeardBoom } from "@aeronautic/engine-sound";
import {
  EngineSound,
  EngineSoundBoom,
  EngineSoundNozzle,
  type EngineSoundHandle,
} from "@aeronautic/engine-sound/react";
import { useFrame, useThree } from "@react-three/fiber";
import { type FC, type RefObject, useLayoutEffect, useRef } from "react";
import type { Group, PerspectiveCamera, Vector3Tuple } from "three";
import { Exhaust } from "../shared/exhaust";
import { useFlyingFighter } from "../shared/fighter";
import { Aim } from "../shared/orbit";
import { useReadout } from "../shared/readout";
import type { View } from "./engine-sound-controls";

/** It comes from here, passes eighty metres off and goes as far again. */
const START_METERS = 1200;
const PASS_METERS = 80;

/** How wide the view is where the fighter is: a zoom held on it. */
const FRAMED_METERS = 24;
const WIDEST_DEGREES = 40;

/** Flying with it, off its left quarter. */
const BESIDE: Vector3Tuple = [-14, 4, 26];
const FIGHTER: Vector3Tuple = [0, 0, 0];

/** What is heard, in words. */
const describe = (sound: EngineSoundHandle, boom: HeardBoom | null) => {
  if (!sound.state.isPlaying) return "Click anywhere to hear it";
  if (sound.delaySeconds < 0) return "Ahead of its own sound: nothing yet";

  const level = Math.max(sound.soundPressureDecibels, 0).toFixed(0);

  const heard = `${level} dB · left the aircraft ${sound.delaySeconds.toFixed(2)} s ago`;

  return boom
    ? `${heard} · sonic boom, ${boom.overpressurePascals.toFixed(0)} Pa`
    : heard;
};

/** Turns the camera to the fighter as it goes by, zoomed in on it. */
const watch = (camera: PerspectiveCamera, fighter: Group) => {
  camera.position.set(-PASS_METERS, 2, 0);
  camera.lookAt(fighter.position);

  const half = FRAMED_METERS / camera.position.distanceTo(fighter.position) / 2;

  camera.fov = Math.min(radiansToDegrees(2 * Math.atan(half)), WIDEST_DEGREES);
  camera.updateProjectionMatrix();
};

/** Flies with the fighter, the zoom off, for the mouse to turn round it. */
const FlyBeside: FC = () => {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;

  useLayoutEffect(() => {
    camera.fov = WIDEST_DEGREES;
    camera.updateProjectionMatrix();
  }, [camera]);

  return <Aim camera={BESIDE} target={FIGHTER} />;
};

/** The fighter, its two engines heard where the camera is. */
export const PassingFighter: FC<{
  view: View;
  volume: number;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ view, volume, line }) => {
  const { scene, animations } = useFlyingFighter();
  const flight = useFlight();
  const fighter = useRef<Group>(null);
  const sound = useRef<EngineSoundHandle>(null);
  const boom = useRef<HeardBoom>(null);

  useFrame(({ camera }, deltaSeconds) => {
    const { current: group } = fighter;

    if (!group || view === "alongside") return;

    group.position.z -= flight.values.airspeedMetersPerSecond * deltaSeconds;

    // Round again: it is a new path, with nothing of the last one to hear
    if (group.position.z < -START_METERS) {
      group.position.z = START_METERS;
      sound.current?.reset();
      boom.current = null;
    }

    watch(camera as PerspectiveCamera, group);
  });

  useReadout(line, () =>
    sound.current ? describe(sound.current, boom.current) : undefined,
  );

  return (
    <group
      ref={fighter}
      position={view === "past" ? [0, 30, START_METERS] : FIGHTER}
    >
      {view === "alongside" && <FlyBeside />}
      <primitive object={scene} />
      {/* The model's own two exhausts, at each engine's throttle */}
      <EngineSound ref={sound} volume={volume}>
        <Airframe object={scene} animations={animations}>
          <AirframeDefaults>
            <Exhaust />
            <EngineSoundNozzle />
          </AirframeDefaults>
        </Airframe>
        <EngineSoundBoom
          onBoom={(heard) => {
            boom.current = heard;
          }}
        />
      </EngineSound>
    </group>
  );
};
