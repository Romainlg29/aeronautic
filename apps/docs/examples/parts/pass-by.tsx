import { radiansToDegrees } from "@aeronautic/core";
import { useFlight } from "@aeronautic/core/react";
import type { EngineSoundHandle } from "@aeronautic/engine-sound/react";
import { useFrame, useThree } from "@react-three/fiber";
import { type FC, type ReactNode, useLayoutEffect, useRef } from "react";
import type { Group, PerspectiveCamera, Vector3Tuple } from "three";
import { Aim } from "../shared/orbit";

/** Where it is heard from. */
export const VIEWS = {
  past: { label: "Flying past" },
  alongside: { label: "Alongside" },
} as const;

export type View = keyof typeof VIEWS;

/** How wide the view is where the aircraft is: a zoom held on it. */
const FRAMED_METERS = 24;
const WIDEST_DEGREES = 40;

/** Flying with it, off its left quarter. */
const BESIDE: Vector3Tuple = [-14, 4, 26];
const AIRCRAFT: Vector3Tuple = [0, 0, 0];

/** The way it goes: how far before and after, how far off and how high. */
export type Pass = {
  startMeters: number;
  offMeters: number;
  heightMeters: number;
};

/** Turns the camera to the aircraft as it goes by, zoomed in on it. */
const watch = (camera: PerspectiveCamera, aircraft: Group, off: number) => {
  camera.position.set(-off, 2, 0);
  camera.lookAt(aircraft.position);

  const half =
    FRAMED_METERS / camera.position.distanceTo(aircraft.position) / 2;

  camera.fov = Math.min(radiansToDegrees(2 * Math.atan(half)), WIDEST_DEGREES);
  camera.updateProjectionMatrix();
};

/** Flies with the aircraft, the zoom off, for the mouse to turn round it. */
const FlyBeside: FC = () => {
  const camera = useThree((state) => state.camera) as PerspectiveCamera;

  useLayoutEffect(() => {
    camera.fov = WIDEST_DEGREES;
    camera.updateProjectionMatrix();
  }, [camera]);

  return <Aim camera={BESIDE} target={AIRCRAFT} />;
};

/**
 * An aircraft that goes by the camera at the flight's airspeed, again and
 * again, or one the camera flies along with.
 */
export const PassBy: FC<{
  view: View;
  pass: Pass;

  /** Called as it starts again: a new path, with nothing of the last to hear */
  onAgain: () => void;
  children: ReactNode;
}> = ({ view, pass, onAgain, children }) => {
  const flight = useFlight();
  const aircraft = useRef<Group>(null);
  const { startMeters, offMeters, heightMeters } = pass;

  useFrame(({ camera }, deltaSeconds) => {
    const { current: group } = aircraft;

    if (!group || view === "alongside") return;

    group.position.z -= flight.values.airspeedMetersPerSecond * deltaSeconds;

    if (group.position.z < -startMeters) {
      group.position.z = startMeters;
      onAgain();
    }

    watch(camera as PerspectiveCamera, group, offMeters);
  });

  return (
    <group
      ref={aircraft}
      position={view === "past" ? [0, heightMeters, startMeters] : AIRCRAFT}
    >
      {view === "alongside" && <FlyBeside />}
      {children}
    </group>
  );
};

/** What is heard, in words. */
export const describeSound = (sound: EngineSoundHandle) => {
  if (!sound.state.isPlaying) return "Click anywhere to hear it";
  if (sound.delaySeconds < 0) return "Ahead of its own sound: nothing yet";

  const level = Math.max(sound.soundPressureDecibels, 0).toFixed(0);

  return `${level} dB · left the aircraft ${sound.delaySeconds.toFixed(2)} s ago`;
};
