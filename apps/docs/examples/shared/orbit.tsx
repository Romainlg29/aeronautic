import { useInstance } from "@aeronautic/core/react";
import { useFrame, useThree } from "@react-three/fiber";
import { type FC, useEffect, useLayoutEffect } from "react";
import type { Vector3Tuple } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const ORIGIN: Vector3Tuple = [0, 0, 0];

/**
 * Orbits the camera round a point with the mouse. Other components find the
 * controls in `useThree`'s `controls`.
 */
export const Orbit: FC<{
  target?: Vector3Tuple;
  enablePan?: boolean;
  minDistance?: number;
  maxDistance?: number;
}> = ({
  target: [x, y, z] = ORIGIN,
  enablePan = true,
  minDistance = 0,
  maxDistance = Infinity,
}) => {
  const { camera, renderer, events, set } = useThree();
  const controls = useInstance(() => new OrbitControls(camera), [camera]);

  // Where the canvas listens, so what is laid over it doesn't orbit
  const element = (events.connected ?? renderer.domElement) as HTMLElement;

  useLayoutEffect(() => {
    controls.enableDamping = true;
    controls.enablePan = enablePan;
    controls.minDistance = minDistance;
    controls.maxDistance = maxDistance;
  }, [controls, enablePan, minDistance, maxDistance]);

  // By value, so a target written inline doesn't undo a pan on every render
  useLayoutEffect(() => {
    controls.target.set(x, y, z);
  }, [controls, x, y, z]);

  useEffect(() => {
    controls.connect(element);
    set({ controls });

    return () => {
      set({ controls: null });
      controls.disconnect();
    };
  }, [controls, element, set]);

  // Before anything that reads the camera
  useFrame(() => void controls.update(), { before: "update" });

  return null;
};

/** What `useThree` gives back as the controls, when `Orbit` set them. */
export const useOrbit = () =>
  useThree((state) => state.controls) as unknown as OrbitControls | null;

/** Moves the camera when what it should frame changes. */
export const Aim: FC<{
  camera: Readonly<Vector3Tuple>;
  target: Readonly<Vector3Tuple>;
}> = ({ camera: [cameraX, cameraY, cameraZ], target: [x, y, z] }) => {
  const camera = useThree((state) => state.camera);
  const orbit = useOrbit();

  useEffect(() => {
    camera.position.set(cameraX, cameraY, cameraZ);
    orbit?.target.set(x, y, z);
    orbit?.update();
  }, [camera, orbit, cameraX, cameraY, cameraZ, x, y, z]);

  return null;
};
