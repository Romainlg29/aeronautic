import type { Flight } from "@aeronautic/core";
import type { Object3D } from "three";
import { AfterburnerBatch as Batch } from "../AfterburnerBatch";
import type { AfterburnerBackdrop } from "../afterburnerHooks";
import type { AfterburnerPresetName, AfterburnerPreset } from "../presets";

// The batches made for nozzles with none above them, one per scene, preset
// and flight: the profile is the batch's, so two aircraft in two providers
// fly through their own air
type SharedBatch = { batch: Batch; users: number };

const sharedBatches = new WeakMap<
  Object3D,
  Map<unknown, Map<Flight | null, SharedBatch>>
>();

/**
 * Take a share of the batch for one scene and preset, making it if need be.
 * @param scene The scene
 * @param preset The preset, by name or as an object
 * @param source The flight it reads, if any
 * @returns The batch, and how to give the share back
 * @internal
 */
export const acquireShared = (
  scene: Object3D,
  preset: AfterburnerPresetName | AfterburnerPreset | undefined,
  source: Flight | null,
  backdrop?: AfterburnerBackdrop,
): [Batch, () => void] => {
  let presets = sharedBatches.get(scene);

  if (presets === undefined) {
    presets = new Map();
    sharedBatches.set(scene, presets);
  }

  let batches = presets.get(preset);

  if (batches === undefined) {
    batches = new Map();
    presets.set(preset, batches);
  }

  let shared = batches.get(source);

  if (shared === undefined) {
    const batch = new Batch({ preset, source, backdrop });

    scene.add(batch.mesh);

    shared = { batch, users: 0 };
    batches.set(source, shared);
  }

  shared.users++;

  const held = shared;
  const byPreset = presets;
  const bySource = batches;

  return [
    held.batch,
    () => {
      held.users--;

      if (held.users === 0) {
        bySource.delete(source);

        if (bySource.size === 0) {
          byPreset.delete(preset);
        }

        held.batch.dispose();
      }
    },
  ];
};
