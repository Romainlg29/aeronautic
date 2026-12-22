import { useFrame } from "@react-three/fiber";
import {
  useContext,
  type RefObject,
  type ReactNode,
  type FC,
  useLayoutEffect,
  useRef,
} from "react";
import type { Object3D } from "three";
import { Flight, type FlightTrackOptions, type FlightInput } from "../Flight";
import { useWarnWhenInitialPropChanges } from "./initialProps";
import { useInstance } from "./useInstance";
import { useFrameOrder } from "./frameOrder";
import { sharedContext } from "./sharedContext";

// The flight, for React
// See docs/design/core.md

const FlightContext = sharedContext<Flight | null>("flight", null);

/**
 * The flight the nearest `<FlightProvider>` holds, for what flies without one.
 * @returns The flight, or null outside one
 * @internal
 */
export const useProvidedFlight = (): Flight | null => useContext(FlightContext);

/**
 * Props for `<FlightProvider>`.
 */
export type FlightProviderProps = FlightTrackOptions & {
  /** A flight made elsewhere, to share. Left out, the provider makes one */
  flight?: Flight;

  /** What the provider's own flight starts with. Write to it after */
  initialValues?: Partial<FlightInput>;

  /**
   * An object to track every frame: the airspeed, the angles, the load
   * factor and the rates are worked out from how it moves. Left out, the
   * flight is only what is written to it
   */
  track?: Object3D | RefObject<Object3D | null> | null;

  children?: ReactNode;
};

/**
 * Whether a value is a ref rather than an object.
 * @param value An object or a ref to one
 * @returns Whether it is a ref
 */
const isRef = (
  value: Object3D | RefObject<Object3D | null>,
): value is RefObject<Object3D | null> => !("isObject3D" in value);

/**
 * Track an object into a flight every frame, before anything reads it.
 * @param props The flight, what to track and how
 * @returns Nothing
 */
const FlightTracker: FC<{
  store: Flight;
  track: Object3D | RefObject<Object3D | null>;
  options: RefObject<FlightTrackOptions>;
}> = ({ store, track, options }) => {
  // Before anything else in the frame, so whatever reads it reads this one
  const order = useFrameOrder(-1);

  useFrame((_unused, delta) => {
    const object = isRef(track) ? track.current : track;

    if (object) {
      store.track(object, delta, options.current);
    }
  }, order);

  useLayoutEffect(() => () => store.resetTracking(), [store]);

  return null;
};

/**
 * One aircraft's flight, for everything inside it: the afterburner, the
 * vapour and the control surfaces read it each frame without rendering.
 *
 * Without `track` it can sit outside the `<Canvas>`, round a HUD as well as
 * the scene. With `track` it must be inside the `<Canvas>`.
 * @param props The flight, or what to start one with, and what to track
 * @returns Its children
 * @example
 * ```tsx
 * import { FlightProvider } from "@aeronautic/core/react";
 * import type { ReactNode } from "react";
 *
 * export const Jet = ({ children }: { children: ReactNode }) => (
 *   <FlightProvider initialValues={{ altitudeMeters: 9000, throttle: 0.8 }}>
 *     {children}
 *   </FlightProvider>
 * );
 * ```
 */
export const FlightProvider: FC<FlightProviderProps> = ({
  flight,
  initialValues,
  track,
  forward,
  up,
  seaLevelY,
  windMetersPerSecond,
  worldUp,
  children,
}) => {
  const own = useInstance(() => new Flight(initialValues), []);
  const store = flight ?? own;

  useWarnWhenInitialPropChanges(
    "FlightProvider",
    "initialValues",
    initialValues,
  );

  // Read in the frame, so options written inline don't resubscribe it
  const options = useRef<FlightTrackOptions>({});

  options.current = {
    forward,
    up,
    seaLevelY,
    windMetersPerSecond,
    worldUp,
  };

  return (
    <FlightContext value={store}>
      {track && <FlightTracker store={store} track={track} options={options} />}
      {children}
    </FlightContext>
  );
};
