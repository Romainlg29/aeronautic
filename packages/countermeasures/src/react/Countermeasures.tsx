import {
  EffectGroup,
  splitSettings,
  useEffectFlight,
  useEffectScene,
  useFlownInstance,
  useInstance,
  useSettings,
  useStableValue,
} from "@aeronautic/core/react";
import { useImperativeHandle, useLayoutEffect, useRef, type FC } from "react";
import type { Group } from "three";
import { Countermeasures as Core } from "../Countermeasures";
import { defaultCountermeasuresSettings } from "../countermeasuresOptions";
import { CountermeasuresDefaults } from "./CountermeasuresDispenser";
import type { CountermeasuresProps } from "./countermeasuresProps";
import { CountermeasuresStoreProvider } from "./countermeasuresStore";

const SETTINGS = defaultCountermeasuresSettings();
const DEFAULT_PARTS = <CountermeasuresDefaults />;

/**
 * One aircraft's flares and chaff, on the group it is, let go from the
 * `<CountermeasuresDispenser>`s inside it. Fire them with
 * `useCountermeasures`, or the ref.
 * @param props What one press lets go, the flare, the chaff and the air
 * @returns The group
 * @example
 * ```tsx
 * import {
 *   Countermeasures,
 *   CountermeasuresDispenser,
 *   type CountermeasuresHandle,
 * } from "@aeronautic/countermeasures/react";
 * import type { Ref } from "react";
 *
 * export const Defended = ({ ref }: { ref: Ref<CountermeasuresHandle> }) => (
 *   <Countermeasures ref={ref} salvo={2}>
 *     <CountermeasuresDispenser position={[-1, -0.5, 4]} />
 *     <CountermeasuresDispenser position={[1, -0.5, 4]} />
 *   </Countermeasures>
 * );
 * ```
 */
export const Countermeasures: FC<CountermeasuresProps> = ({
  target,
  forward,
  up,
  quality = "high",
  flight: givenFlight,
  pass: givenPass,
  ref,
  children = DEFAULT_PARTS,
  ...rest
}) => {
  const [settings, groupProps] = splitSettings(SETTINGS, rest);
  const { backdrop, pass } = useEffectScene("<Countermeasures>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const stableQuality = useStableValue(quality);

  const countermeasures = useInstance(
    () => new Core({ ...settings, dispensers: [], quality, backdrop }),
    [pass, backdrop],
  );

  // The lights stay in the aircraft, lighting the scene; what is drawn goes
  // in the pass, over the backdrop
  useLayoutEffect(() => {
    if (!pass) return;

    const { glare, trail, smoke, clouds } = countermeasures;

    pass.scene.add(glare, trail, smoke, clouds);

    return () => void pass.scene.remove(glare, trail, smoke, clouds);
  }, [pass, countermeasures]);

  // A new target is a new group: hang the countermeasures on it
  useLayoutEffect(() => {
    group.current?.add(countermeasures.group);

    return () => void countermeasures.group.removeFromParent();
  }, [countermeasures, target]);

  useSettings(countermeasures, settings);
  useFlownInstance(countermeasures, { forward, up }, flight);

  useLayoutEffect(
    () => countermeasures.setQuality(stableQuality),
    [countermeasures, stableQuality],
  );

  useImperativeHandle(ref, () => countermeasures, [countermeasures]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <CountermeasuresStoreProvider instance={countermeasures}>
        {children}
      </CountermeasuresStoreProvider>
    </EffectGroup>
  );
};
