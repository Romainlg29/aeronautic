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
 * @param flight The flight it reads, if any
 * @returns The batch, and how to give the share back
 * @internal
 */
export const acquireShared = (
  scene: Object3D,
  preset: AfterburnerPresetName | AfterburnerPreset | undefined,
  flight: Flight | null,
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

  let shared = batches.get(flight);

  if (shared === undefined) {
    const batch = new Batch({ preset, flight, backdrop });

    scene.add(batch.mesh);

    shared = { batch, users: 0 };
    batches.set(flight, shared);
  }

  shared.users++;

  const held = shared;
  const byPreset = presets;
  const byFlight = batches;

  return [
    held.batch,
    () => {
      held.users--;

      if (held.users === 0) {
        byFlight.delete(flight);

        if (byFlight.size === 0) {
          byPreset.delete(preset);
        }

        held.batch.dispose();
      }
    },
  ];
};
