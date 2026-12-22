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
import { Countermeasures as Core } from "../Countermeasures";
import type { Dispenser } from "../types";
import type { CountermeasuresProps } from "./countermeasuresProps";

/**
 * How a dispenser adds itself to its `<Countermeasures>`.
 * @internal
 */
export const CountermeasuresContext = sharedContext<AddPart<Dispenser> | null>(
  "countermeasures",
  null,
);

type Given<Name extends keyof CountermeasuresProps> = NonNullable<
  CountermeasuresProps[Name]
>;

const apply = {
  airframe: (core: Core, value: Given<"airframe">) =>
    core.updateAirframe(value),
  flare: (core: Core, value: Given<"flare">) => core.updateFlare(value),
  chaff: (core: Core, value: Given<"chaff">) => core.updateChaff(value),
  program: (core: Core, value: Given<"program">) => core.updateProgram(value),
  flight: (core: Core, value: Given<"flight">) => core.updateFlight(value),
  air: (core: Core, value: Given<"air">) => core.updateAir(value),
  look: (core: Core, value: Given<"look">) => core.updateLook(value),
  quality: (core: Core, value: Given<"quality">) => core.setQuality(value),
};

/** Each change of `fire` fires once; its first value, nothing */
const useFire = (core: Core, fire: CountermeasuresProps["fire"]) => {
  const fired = useRef(fire);

  useLayoutEffect(() => {
    if (fire === fired.current) return;

    fired.current = fire;
    core.fire();
  }, [core, fire]);
};

/**
 * One aircraft's flare and chaff dispensers, on the group it is. They are its
 * `airframe`'s, or the `<Dispenser>`s inside it.
 * @param props Where they are, the flare, the chaff, the program, the air
 * @returns The group
 * @example
 * ```tsx
 * import { Countermeasures, Dispenser } from "@aeronautic/countermeasures/react";
 *
 * export const Defended = ({ presses }: { presses: number }) => (
 *   <Countermeasures fire={presses} program={{ salvo: 2 }}>
 *     <Dispenser position={[-1, -0.5, 4]} />
 *     <Dispenser position={[1, -0.5, 4]} />
 *   </Countermeasures>
 * );
 * ```
 */
export const Countermeasures: FC<CountermeasuresProps> = ({
  airframe,
  flare,
  chaff,
  program,
  flight,
  air,
  look,
  fire,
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
  const { backdrop, pass } = useEffectScene("<Countermeasures>", givenPass);
  const flown = useFlightSource(source);
  const group = useRef<Group>(null);
  const [dispensers, addDispenser] = usePartList<Dispenser>();

  const shape = useMemo(
    () => (dispensers.length > 0 ? { ...airframe, dispensers } : airframe),
    [airframe, dispensers],
  );

  const core = useInstance(
    () => new Core({ airframe, flare, chaff, quality, backdrop }),
    [pass, backdrop],
  );

  // The lights stay in the aircraft, lighting the scene; what is drawn goes
  // in the pass, over the backdrop
  useLayoutEffect(() => {
    if (!pass) return;

    pass.scene.add(core.glare, core.trail, core.smoke, core.clouds);

    return () =>
      void pass.scene.remove(core.glare, core.trail, core.smoke, core.clouds);
  }, [pass, core]);

  // A new target is a new group: hang the countermeasures on it
  useLayoutEffect(() => {
    group.current?.add(core.group);

    return () => void core.group.removeFromParent();
  }, [core, target]);

  useAppliedProp(core, shape, apply.airframe);
  useAppliedProp(core, flare, apply.flare);
  useAppliedProp(core, chaff, apply.chaff);
  useAppliedProp(core, program, apply.program);
  useAppliedProp(core, flight, apply.flight);
  useAppliedProp(core, air, apply.air);
  useAppliedProp(core, look, apply.look);
  useAppliedProp(core, quality, apply.quality);
  useFlownInstance(core, { forward, up }, flown);

  useFire(core, fire);

  useImperativeHandle(ref, () => core, [core]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <CountermeasuresContext value={addDispenser}>
        {children}
      </CountermeasuresContext>
    </EffectGroup>
  );
};
