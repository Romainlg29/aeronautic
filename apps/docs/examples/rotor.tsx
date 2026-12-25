import type { RotorHandle } from "@aeronautic/rotor/react";
import { type FC, useRef } from "react";
import type { Vector3Tuple } from "three";
import { Helicopter } from "./parts/helicopter";
import { RotorControls } from "./parts/rotor-controls";
import {
  GROUNDS,
  HUB_METERS,
  START_SETTINGS,
  VIEWS,
} from "./parts/rotor-settings";
import { Note, useSettings } from "./shared/controls";
import { Aim } from "./shared/orbit";
import { useReadout } from "./shared/readout";
import { Stage } from "./shared/stage";

const START_CAMERA: Vector3Tuple = [...VIEWS[START_SETTINGS.view].camera];

/** A helicopter hovering over dust, sand, snow or the sea. */
const RotorExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const rotor = useRef<RotorHandle>(null);
  const line = useRef<HTMLSpanElement>(null);
  const { camera, up } = VIEWS[settings.view];
  const ground = GROUNDS[settings.surface];
  const target: Vector3Tuple = [
    0,
    (settings.heightMeters + HUB_METERS) * up,
    0,
  ];

  useReadout(line, () => {
    if (!rotor.current) return;

    const { state } = rotor.current;

    return (
      `downwash ${state.inducedMetersPerSecond.toFixed(1)} m/s · ` +
      `along the ground ${state.outwashMetersPerSecond.toFixed(1)} m/s · ` +
      `lifting ${state.liftedKilogramsPerSecond.toFixed(1)} kg/s`
    );
  });

  return (
    <Stage
      camera={START_CAMERA}
      target={target}
      floor={null}
      daylight
      overlay={
        <>
          <RotorControls settings={settings} change={change} />
          <Note line={line} />
        </>
      }
    >
      <Aim
        camera={[camera[0], camera[1], camera[2]]}
        target={target}
        key={settings.view}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4000, 4000]} />
        <meshStandardMaterial
          color={ground.color}
          roughness={ground.roughness}
        />
      </mesh>
      <Helicopter settings={settings} rotor={rotor} />
    </Stage>
  );
};

export default RotorExample;
