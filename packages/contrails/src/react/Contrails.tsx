import {
  EffectGroup,
  sharedContext,
  useAppliedProp,
  useEffectScene,
  useFlightSource,
  useFlownInstance,
  useInstance,
  usePartList,
  type AddPart,
} from "@aeronautic/core/react";

import {
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  type FC,
} from "react";
import type { Group } from "three";
import { Contrails as Core } from "../Contrails";
import type { ContrailEngine as Engine } from "../types";
import type { ContrailsProps } from "./contrailsProps";

/**
 * How an engine adds itself to its `<Contrails>`.
 * @internal
 */
export const ContrailsContext = sharedContext<AddPart<Engine> | null>(
  "contrails",
  null,
);

type Setters = Required<
  Pick<ContrailsProps, "airframe" | "flight" | "air" | "look" | "fuel">
> & { quality: NonNullable<ContrailsProps["quality"]> };

const apply = {
  airframe: (trails: Core, value: Setters["airframe"]) =>
    trails.updateAirframe(value),
  flight: (trails: Core, value: Setters["flight"]) =>
    trails.updateFlight(value),
  air: (trails: Core, value: Setters["air"]) => trails.updateAir(value),
  look: (trails: Core, value: Setters["look"]) => trails.updateLook(value),
  fuel: (trails: Core, value: Setters["fuel"]) => trails.setFuel(value),
  quality: (trails: Core, value: Setters["quality"]) =>
    trails.setQuality(value),
};

/**
 * One aircraft's contrails, following the group it is. The engines are its
 * `airframe`'s, or the `<ContrailEngine>`s inside it.
 * @param props The aircraft, its flight, its day and what it burns
 * @returns The group
 * @example
 * ```tsx
 * import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";
 *
 * export const Airliner = () => (
 *   <Contrails air={{ altitudeMeters: 11_000, relativeHumidity: 0.7 }}>
 *     <ContrailEngine position={[-5, 0, 2]} />
 *     <ContrailEngine position={[5, 0, 2]} />
 *   </Contrails>
 * );
 * ```
 */
export const Contrails: FC<ContrailsProps> = ({
  airframe,
  flight,
  air,
  look,
  fuel = "kerosene",
  lengthSeconds,
  target,
  forward,
  up,
  quality = "high",
  source,
  pass: givenPass,
  ref,
  children,
  ...groupProps
}) => {
  const { scene, backdrop } = useEffectScene("<Contrails>", givenPass);
  const flown = useFlightSource(source);
  const group = useRef<Group>(null);
  const [engines, addEngine] = usePartList<Engine>();

  const shape = useMemo(
    () => (engines.length > 0 ? { ...airframe, engines } : airframe),
    [airframe, engines],
  );

  const trails = useInstance(
    () => new Core({ airframe, flight, air, look, fuel, quality, backdrop }),
    [scene, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(trails.mesh);

    return () => void trails.mesh.removeFromParent();
  }, [scene, trails]);

  // A new target is a new group: follow it
  useLayoutEffect(() => {
    trails.object = group.current;
  }, [trails, target]);

  useAppliedProp(trails, shape, apply.airframe);
  useAppliedProp(trails, flight, apply.flight);
  useAppliedProp(trails, air, apply.air);
  useAppliedProp(trails, look, apply.look);
  useAppliedProp(trails, fuel, apply.fuel);
  useAppliedProp(trails, quality, apply.quality);
  useFlownInstance(trails, { forward, up }, flown);

  useLayoutEffect(() => {
    if (lengthSeconds !== undefined) trails.setLength(lengthSeconds);
  }, [trails, lengthSeconds]);

  useImperativeHandle(ref, () => trails, [trails]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <ContrailsContext value={addEngine}>{children}</ContrailsContext>
    </EffectGroup>
  );
};
