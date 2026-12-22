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
import { Contrails as Core } from "../Contrails";
import { defaultContrailsSettings } from "../contrailsOptions";
import { ContrailsDefaults } from "./ContrailEngine";
import type { ContrailsProps } from "./contrailsProps";
import { ContrailsStoreProvider } from "./contrailsStore";

const SETTINGS = defaultContrailsSettings();
const DEFAULT_PARTS = <ContrailsDefaults />;

/**
 * One aircraft's contrails, following the group it is: a trail from each
 * `<ContrailEngine>` inside it.
 * @param props The aircraft, its flight, its day and what it burns
 * @returns The group
 * @example
 * ```tsx
 * import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";
 *
 * export const Airliner = () => (
 *   <Contrails altitudeMeters={11_000} relativeHumidity={0.7}>
 *     <ContrailEngine position={[-5, 0, 2]} />
 *     <ContrailEngine position={[5, 0, 2]} />
 *   </Contrails>
 * );
 * ```
 */
export const Contrails: FC<ContrailsProps> = ({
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
  const { scene, backdrop } = useEffectScene("<Contrails>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const group = useRef<Group>(null);
  const stableQuality = useStableValue(quality);

  const contrails = useInstance(
    () => new Core({ ...settings, engines: [], quality, backdrop }),
    [scene, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(contrails.mesh);

    return () => void contrails.mesh.removeFromParent();
  }, [scene, contrails]);

  // A new target is a new group: follow it
  useLayoutEffect(() => {
    contrails.object = group.current;
  }, [contrails, target]);

  useSettings(contrails, settings);
  useFlownInstance(contrails, { forward, up }, flight);

  useLayoutEffect(
    () => contrails.setQuality(stableQuality),
    [contrails, stableQuality],
  );

  useImperativeHandle(ref, () => contrails, [contrails]);

  return (
    <EffectGroup ref={group} target={target} {...groupProps}>
      <ContrailsStoreProvider instance={contrails}>
        {children}
      </ContrailsStoreProvider>
    </EffectGroup>
  );
};
