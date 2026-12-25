import { useFrame, useThree } from "@react-three/fiber";
import {
  type FC,
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useLayoutEffect,
} from "react";
import type { Camera } from "three";
import { CameraShake as Core } from "../CameraShake";
import type { Flight } from "../Flight";
import type { CameraShakeSettings } from "../shake/cameraShakeOptions";
import { CameraShakeStoreProvider } from "./cameraShakeStore";
import { useEffectFlight, useSettings } from "./effect";
import { useFrameOrder, useRestoreOrder } from "./frameOrder";
import { useInstance } from "./useInstance";

/** Props for `<CameraShake>`: its settings, and these. */
export type CameraShakeProps = CameraShakeSettings & {
  /** The camera to shake. By default the canvas's own */
  camera?: Camera;

  /**
   * The flight that shakes it. By default the nearest `<FlightProvider>`'s;
   * null leaves only the jolts
   */
  flight?: Flight | null;

  /** Hold it as it is */
  paused?: boolean;

  /**
   * When it shakes the camera in the frame, which must be after whatever moves
   * it: the lowest first, and above 0 it takes over rendering. The same on
   * React Three Fiber 9 and 10
   */
  priority?: number;

  ref?: Ref<Core | null>;

  /** What jolts it, and what moves the camera: it goes first in here */
  children?: ReactNode;
};

/**
 * The canvas's camera, shaken as its aircraft is: by gusts, by the wing's
 * buffet, and by the jolts `useCameraShake` gives it. It is put back before the
 * next frame, so controls and chase cameras never see it.
 * @param props Its settings, the camera and the flight
 * @returns Its children
 * @example
 * ```tsx
 * import { CameraShake, FlightProvider } from "@aeronautic/core/react";
 *
 * export const Cockpit = () => (
 *   <FlightProvider initialValues={{ airspeedMetersPerSecond: 220 }}>
 *     <CameraShake gustMetersPerSecond={1.5} />
 *   </FlightProvider>
 * );
 * ```
 */
export const CameraShake: FC<CameraShakeProps> = ({
  camera: givenCamera,
  flight: givenFlight,
  paused = false,
  priority = 0,
  ref,
  children,
  ...settings
}) => {
  const canvasCamera = useThree((state) => state.camera);
  const camera = givenCamera ?? canvasCamera;
  const flight = useEffectFlight(givenFlight);
  const shake = useInstance(() => new Core({ ...settings, flight }), []);
  const order = useFrameOrder(priority);
  const restoreOrder = useRestoreOrder();

  useSettings(shake, settings);
  useImperativeHandle(ref, () => shake, [shake]);

  useLayoutEffect(() => {
    shake.flight = flight;
  }, [shake, flight]);

  useFrame(() => shake.restore(), restoreOrder);
  useFrame((_unused, delta) => {
    if (!paused) shake.update(delta);

    shake.apply(camera);
  }, order);

  return (
    <CameraShakeStoreProvider instance={shake}>
      {children}
    </CameraShakeStoreProvider>
  );
};
