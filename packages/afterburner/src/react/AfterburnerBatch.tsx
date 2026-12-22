import {
  useEffectFlight,
  useEffectScene,
  useInstance,
  useSettings,
  useStableValue,
} from "@aeronautic/core/react";
import { useImperativeHandle, useLayoutEffect, type FC } from "react";
import { AfterburnerBatch as Batch } from "../AfterburnerBatch";
import type { AfterburnerBatchProps } from "./afterburnerBatchProps";
import { AfterburnerBatchStoreProvider } from "./afterburnerBatchStore";

/**
 * One batch of plumes, shared by every `<Afterburner>` inside it: for taking
 * control of the air they burn in, the camera's exposure and the quality.
 * @param props How the batch is set up
 * @returns Its children, inside the batch
 * @example
 * ```tsx
 * import { Afterburner, AfterburnerBatch } from "@aeronautic/afterburner/react";
 *
 * export const Twin = () => (
 *   <AfterburnerBatch preset="afterburner" altitudeMeters={9000} exposure={80}>
 *     <Afterburner position={[-0.6, 0, 5]} />
 *     <Afterburner position={[0.6, 0, 5]} />
 *   </AfterburnerBatch>
 * );
 * ```
 */
export const AfterburnerBatch: FC<AfterburnerBatchProps> = ({
  preset,
  quality = "high",
  flight: givenFlight,
  pass: givenPass,
  ref,
  children,
  ...settings
}) => {
  const { scene, backdrop } = useEffectScene("<AfterburnerBatch>", givenPass);
  const flight = useEffectFlight(givenFlight);
  const stableQuality = useStableValue(quality);

  const batch = useInstance(
    () => new Batch({ ...settings, preset, quality, backdrop }),
    [scene, preset, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(batch.mesh);

    return () => void batch.mesh.removeFromParent();
  }, [scene, batch]);

  useSettings(batch, settings);

  useLayoutEffect(
    () => batch.setQuality(stableQuality),
    [batch, stableQuality],
  );

  useLayoutEffect(() => {
    batch.flight = flight;
  }, [batch, flight]);

  useImperativeHandle(ref, () => batch, [batch]);

  return (
    <AfterburnerBatchStoreProvider instance={batch}>
      {children}
    </AfterburnerBatchStoreProvider>
  );
};
