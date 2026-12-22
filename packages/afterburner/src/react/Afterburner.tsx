import type { FlightValues } from "@aeronautic/core";
import {
  EffectGroup,
  useEffectFlight,
  useEffectScene,
  useInstance,
  splitSettings,
  useSettings,
  useThrust,
} from "@aeronautic/core/react";
import { useImperativeHandle, useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import { AFTERBURNER_MAX_THROTTLE } from "../plumeProfile";
import { AFTERBURNER_SETTINGS } from "../presets";
import { useProvidedBatch } from "./afterburnerBatchStore";
import { NozzleControl } from "./NozzleControl";
import type { AfterburnerProps } from "./afterburnerProps";
import { acquireShared } from "./sharedBatches";

const flightThrottle = (values: Readonly<FlightValues>) => values.throttle;

/**
 * Run the nozzle at a number, or at what a function reads from the flight: its
 * own, its engine's or the flight's throttle.
 * @param control The nozzle's control
 * @param throttle The component's `throttle`
 * @param given The component's `flight`
 */
const useThrottle = (
  control: NozzleControl,
  throttle: AfterburnerProps["throttle"],
  given: AfterburnerProps["flight"],
) => {
  const flight = useEffectFlight(given);
  const thrust = useThrust();
  const asked = throttle ?? thrust?.throttle ?? flightThrottle;
  const from = typeof asked === "function" && flight ? asked : null;

  const held = typeof asked === "number" ? asked : AFTERBURNER_MAX_THROTTLE;

  // Taken up at once, rather than at the flight's next change
  useLayoutEffect(() => {
    control.follow(from, from && flight ? from(flight.values) : held);
  }, [control, from, flight, held]);
};

/**
 * Put the nozzle in its batch: the one given, the one above, or one shared with
 * the scene's other nozzles of that preset.
 * @param control The nozzle's control
 * @param props The component's
 */
const useNozzle = (
  control: NozzleControl,
  { batch: given, preset, flight: givenFlight, target }: AfterburnerProps,
) => {
  const { scene, backdrop } = useEffectScene("<Afterburner>");
  const above = useProvidedBatch();
  const flight = useEffectFlight(givenFlight);

  useLayoutEffect(() => {
    const { object } = control;

    if (object === null) return;

    const batch = given ?? above;

    if (batch) return control.enter(batch, object, preset);

    const [shared, release] = acquireShared(scene, preset, flight, backdrop);
    const leave = control.enter(shared, object, preset);

    return () => {
      leave();
      release();
    };
  }, [control, scene, backdrop, above, given, preset, target, flight]);
};

/**
 * A nozzle. The plume streams out along the group's local +Z, aft of an
 * aircraft flying along -Z, and follows it.
 * @param props Where the nozzle is, and how its plume looks
 * @returns The group
 * @example
 * ```tsx
 * import { Afterburner } from "@aeronautic/afterburner/react";
 *
 * export const Engine = ({ throttle }: { throttle: number }) => (
 *   <Afterburner
 *     preset="afterburner"
 *     position={[0, 0, 5]}
 *     exitMach={1.6}
 *     throttle={throttle}
 *   />
 * );
 * ```
 */
export const Afterburner: FC<AfterburnerProps> = (props) => {
  const {
    preset: _preset,
    throttle,
    flight,
    batch: _batch,
    target: givenTarget,
    direction,
    ref,
    children,
    ...rest
  } = props;

  const [settings, groupProps] = splitSettings(AFTERBURNER_SETTINGS, rest);

  const thrust = useThrust();
  const target = givenTarget === undefined ? thrust?.anchor : givenTarget;
  const group = useRef<Group>(null);
  const control = useInstance(() => new NozzleControl(), []);

  // A new target is a new group
  useLayoutEffect(() => {
    control.object = group.current;
  }, [control, target]);

  const aimed = direction !== undefined;
  const [x, y, z] = direction ?? [0, 0, 0];

  useLayoutEffect(() => {
    if (aimed) control.setDirection([x, y, z]);
  }, [control, aimed, x, y, z, target]);

  useThrottle(control, throttle, flight);
  useSettings(control, settings);
  useNozzle(control, { ...props, target });
  useImperativeHandle(ref, () => control, [control]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      {children}
    </EffectGroup>
  );
};
