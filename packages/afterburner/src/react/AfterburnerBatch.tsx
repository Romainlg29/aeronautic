import {
  sharedContext,
  useAppliedProp,
  useEffectScene,
  useFlightSource,
  useInstance,
} from "@aeronautic/core/react";
import {
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  type FC,
} from "react";
import { AfterburnerBatch as Batch } from "../AfterburnerBatch";
import type { AfterburnerBatchProps } from "./afterburnerBatchProps";

/**
 * The batch above, for the nozzles inside it.
 * @internal
 */
export const BatchContext = sharedContext<Batch | null>(
  "afterburner-batch",
  null,
);

/**
 * The batch the nearest `<AfterburnerBatch>` provides.
 * @returns The batch, or null outside one
 * @example
 * ```tsx
 * import { useAfterburnerBatch } from "@aeronautic/afterburner/react";
 *
 * export const useNearPlumes = () =>
 *   useAfterburnerBatch()?.stats().near ?? 0;
 * ```
 */
export const useAfterburnerBatch = (): Batch | null => useContext(BatchContext);

type Given<Name extends keyof AfterburnerBatchProps> = NonNullable<
  AfterburnerBatchProps[Name]
>;

const NO_PROFILE: Given<"profile"> = {};

const apply = {
  profile: (batch: Batch, value: Given<"profile">) => batch.setProfile(value),
  quality: (batch: Batch, value: Given<"quality">) => batch.setQuality(value),
};

type Limits = Required<
  Pick<
    AfterburnerBatchProps,
    | "timeScale"
    | "responseSeconds"
    | "minScreenFraction"
    | "detailDistanceMeters"
    | "cheapDistanceMeters"
  >
>;

const useLimits = (batch: Batch, limits: Limits) => {
  const { timeScale, responseSeconds, minScreenFraction } = limits;
  const { detailDistanceMeters, cheapDistanceMeters } = limits;

  useLayoutEffect(() => {
    batch.timeScale = timeScale;
    batch.responseSeconds = responseSeconds;
    batch.minScreenFraction = minScreenFraction;
    batch.detailDistanceMeters = detailDistanceMeters;
    batch.cheapDistanceMeters = cheapDistanceMeters;
  }, [
    batch,
    timeScale,
    responseSeconds,
    minScreenFraction,
    detailDistanceMeters,
    cheapDistanceMeters,
  ]);
};

/**
 * One batch of plumes, shared by every `<Afterburner>` inside it: for taking
 * control of its profile, quality and hooks, or reading its stats.
 * @param props How the batch is set up
 * @returns Its children, inside the batch
 * @example
 * ```tsx
 * import { Afterburner, AfterburnerBatch } from "@aeronautic/afterburner/react";
 *
 * export const Twin = () => (
 *   <AfterburnerBatch preset="afterburner" quality="medium">
 *     <Afterburner position={[-0.6, 0, 5]} />
 *     <Afterburner position={[0.6, 0, 5]} />
 *   </AfterburnerBatch>
 * );
 * ```
 */
export const AfterburnerBatch: FC<AfterburnerBatchProps> = ({
  preset,
  profile = NO_PROFILE,
  quality = "high",
  haze = true,
  hooks,
  timeScale = 1,
  responseSeconds = 0.25,
  minScreenFraction = 0.001,
  detailDistanceMeters = 900,
  cheapDistanceMeters = 3000,
  pass: givenPass,
  source,
  ref,
  children,
}) => {
  const { scene, backdrop } = useEffectScene("<AfterburnerBatch>", givenPass);
  const flight = useFlightSource(source);

  const batch = useInstance(
    () => new Batch({ preset, profile, quality, haze, hooks, backdrop }),
    [scene, preset, backdrop],
  );

  useLayoutEffect(() => {
    scene.add(batch.mesh);

    return () => void batch.mesh.removeFromParent();
  }, [scene, batch]);

  useAppliedProp(batch, profile, apply.profile);
  useAppliedProp(batch, quality, apply.quality);
  useLimits(batch, {
    timeScale,
    responseSeconds,
    minScreenFraction,
    detailDistanceMeters,
    cheapDistanceMeters,
  });

  useLayoutEffect(() => {
    batch.source = flight;
  }, [batch, flight]);

  useLayoutEffect(() => {
    batch.setHaze(haze);
  }, [batch, haze]);

  useLayoutEffect(() => {
    batch.setHooks(hooks);
  }, [batch, hooks]);

  useImperativeHandle(ref, () => batch, [batch]);

  return <BatchContext value={batch}>{children}</BatchContext>;
};
