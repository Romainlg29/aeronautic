import type { Flight, FlightValues } from "@aeronautic/core";
import type { ThreeElements } from "@react-three/fiber";
import type { Ref } from "react";
import type { Group, Object3D } from "three";
import type { AfterburnerBatch as Batch } from "../AfterburnerBatch";
import type {
  AfterburnerNozzle,
  AfterburnerOffset,
} from "../AfterburnerNozzle";
import type {
  AfterburnerParamsInput,
  AfterburnerPreset,
  AfterburnerPresetName,
} from "../presets";
import type { AfterburnerParams } from "../types";

/**
 * What an `<Afterburner>`'s ref holds.
 *
 * Stable for the component's life, and safe to write before the nozzle is in
 * its batch: whatever was written is applied when it gets there.
 */
export type AfterburnerHandle = {
  /**
   * How hard the engine is running: 0 to 1 dry, on to 1.1 at full reheat.
   * Cheap to write every frame
   */
  throttle: number;

  /** Retune the nozzle, over its preset and the defaults: replaces them all */
  setParams: (params: AfterburnerParamsInput) => void;

  /**
   * Change some params and keep the rest, such as `exitMach`. The `params`
   * prop wins again whenever it changes. Altitude, airspeed and the day are
   * the batch's: `updateProfile` on its ref
   */
  updateParams: (params: AfterburnerParamsInput) => void;

  /**
   * Move or turn the nozzle in the frame it sits in: its parent's, or the
   * `target`'s. The same as writing to `object`, the group, directly
   */
  setOffset: (offset: AfterburnerOffset) => void;

  /** Point the plume, in that same frame */
  setDirection: (direction: readonly [number, number, number]) => void;

  /** The params it is drawn with, once it is in a batch */
  readonly params: Readonly<AfterburnerParams> | null;

  /** The group the plume leaves from */
  readonly object: Group | null;

  /** The nozzle in its batch, once it is in one */
  readonly nozzle: AfterburnerNozzle | null;

  /** The batch drawing it, once it is in one */
  readonly batch: Batch | null;
};

/**
 * Props for `<Afterburner>`: every `<group>` prop, and these.
 */
export type AfterburnerProps = Omit<ThreeElements["group"], "ref"> & {
  /**
   * Which look to start from. Outside an `<AfterburnerBatch>` this also picks
   * the batch, and with it the plume's profile.
   */
  preset?: AfterburnerPresetName | AfterburnerPreset;

  /** How this plume looks, over the preset. Compared field by field */
  params?: AfterburnerParamsInput;

  /**
   * How hard the engine is running: 0 to 1 dry, on to 1.1 at full reheat.
   * Or a function of the flight's values, read only when the flight changes,
   * as `(f) => f.throttle * 0.9`. Left out, it runs at its `<Engine>`'s
   * throttle inside one, else at the flight's inside a `<FlightProvider>`,
   * else at full reheat
   */
  throttle?: number | ((values: Readonly<FlightValues>) => number);

  /**
   * The flight it flies with, outside an `<AfterburnerBatch>`: its batch
   * reads the air from it, and the throttle when none is given. By default
   * the nearest `<FlightProvider>`'s; null flies only the props
   */
  source?: Flight | null;

  /** Draw it with this batch rather than the nearest one */
  batch?: Batch;

  /**
   * Sit on this object rather than where the component is in the tree: a
   * mesh, group or bone from anywhere in the scene, such as a node of a loaded
   * model. `position` and `rotation` are then in its frame, so they place the
   * nozzle on it. For a mesh of your own in JSX, keep it in state from a
   * callback ref: `ref={setHull}` then `target={hull}`. Inside an `<Engine>`
   * it defaults to the engine's exhaust; null sits where it is in the tree
   */
  target?: Object3D | null;

  /**
   * Which way the exhaust streams, in the frame the group sits in. Wins over
   * `rotation`, and saves working out the turn that takes +Z there
   */
  direction?: readonly [number, number, number];

  ref?: Ref<AfterburnerHandle>;
};
