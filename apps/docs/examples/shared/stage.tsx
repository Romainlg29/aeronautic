import { Canvas } from "@react-three/fiber";
import { Moon, Sun } from "lucide-react";
import { type FC, type ReactNode, Suspense, useContext, useState } from "react";
import type { Vector3Tuple } from "three";
import { CAMERA_FAR_METERS } from "@/lib/camera";
import { Controls, Toggle } from "./controls";
import { ClearOfHost, ControlsHostContext } from "./controls-host";
import { Grade, Reflections } from "./grade";
import { useOnScreen } from "./on-screen";
import { Orbit } from "./orbit";
import { Sky } from "./sky";

const CAMERA: Vector3Tuple = [-16, 4, 10];
const TARGET: Vector3Tuple = [0, 0, 8];

/** Turns the sky over, from night to day and back. */
const SkySwitch: FC<{ day: boolean; onChange: (day: boolean) => void }> = ({
  day,
  onChange,
}) => {
  const host = useContext(ControlsHostContext);
  const Icon = day ? Moon : Sun;

  if (host) {
    return (
      <Controls>
        <Toggle label="daylight" value={day} onChange={onChange} />
      </Controls>
    );
  }

  return (
    <button
      type="button"
      className="example-sky"
      onClick={() => onChange(!day)}
      aria-label={`Switch to ${day ? "night" : "day"}`}
    >
      <Icon size={14} />
      {day ? "Night" : "Day"}
    </button>
  );
};

/** The canvas of every example: WebGPU, drawn only while it is on screen. */
export const ExampleCanvas: FC<{
  camera?: Vector3Tuple;
  fov?: number;
  overlay?: ReactNode;

  /** For a scene seen to the horizon */
  reversedDepthBuffer?: boolean;
  children: ReactNode;
}> = ({
  camera = CAMERA,
  fov = 40,
  overlay,
  reversedDepthBuffer = false,
  children,
}) => {
  const [frame, visible] = useOnScreen();
  const host = useContext(ControlsHostContext);

  return (
    <div ref={frame} className="example">
      <Canvas
        frameloop={visible ? "always" : "never"}
        dpr={[1, 1.5]}
        camera={{ position: camera, fov, near: 0.1, far: CAMERA_FAR_METERS }}
        renderer={{ antialias: false, reversedDepthBuffer }}
      >
        <ClearOfHost hosted={host !== null} />
        {children}
      </Canvas>
      {overlay}
    </div>
  );
};

export type StageProps = {
  children: ReactNode;
  camera?: Vector3Tuple;
  target?: Vector3Tuple;
  fov?: number;

  /** Where the grid is, in metres below the nozzle; null for none */
  floor?: number | null;

  /** Laid over the canvas: controls, a readout */
  overlay?: ReactNode;

  /** An environment map, for a loaded model's metal */
  reflections?: boolean;

  /** Starts under a daylit sky rather than at night */
  daylight?: boolean;

  /** Off for a scene that lights itself in physical units */
  sky?: boolean;
};

/**
 * A live example: a WebGPU canvas, the tone map and bloom the plumes are
 * graded for, a sky to switch from night to day, and a camera to orbit.
 */
export const Stage: FC<StageProps> = ({
  children,
  camera,
  target = TARGET,
  fov,
  floor = -3,
  overlay,
  reflections = false,
  daylight = false,
  sky = true,
}) => {
  const [day, setDay] = useState(daylight);

  return (
    <ExampleCanvas
      camera={camera}
      fov={fov}
      overlay={
        <>
          {overlay}
          {sky && <SkySwitch day={day} onChange={setDay} />}
        </>
      }
    >
      <Grade>
        <Sky day={day} floorMeters={floor} lamps={sky} />
        {reflections && <Reflections />}
        {/* A loaded model streams in, the plumes around it waiting for it */}
        <Suspense fallback={null}>{children}</Suspense>
        <Orbit target={target} />
      </Grade>
    </ExampleCanvas>
  );
};
