import type { FlightValues } from "@aeronautic/core";
import type { Group } from "three";
import type { AfterburnerBatch } from "../AfterburnerBatch";
import {
  writeOffset,
  type AfterburnerNozzle,
  type AfterburnerOffset,
} from "../AfterburnerNozzle";
import type {
  AfterburnerParamsInput,
  AfterburnerPreset,
  AfterburnerPresetName,
} from "../presets";
import type { AfterburnerParams } from "../types";
import type { AfterburnerHandle } from "./afterburnerProps";

type ThrottleFrom = ((values: Readonly<FlightValues>) => number) | null;

/**
 * What an `<Afterburner>`'s ref holds: what has been asked of the nozzle, kept
 * so that a new one, in a new batch, picks it up.
 * @internal
 */
export class NozzleControl implements AfterburnerHandle {
  object: Group | null = null;
  nozzle: AfterburnerNozzle | null = null;

  protected _throttle = 0;
  protected _from: ThrottleFrom = null;
  protected _params: AfterburnerParamsInput | undefined;
  protected _preset: AfterburnerPresetName | AfterburnerPreset | undefined;

  get throttle(): number {
    return this._throttle;
  }

  /** Written by hand, it stops following the flight's */
  set throttle(value: number) {
    this.follow(null, value);
  }

  get params(): Readonly<AfterburnerParams> | null {
    return this.nozzle?.params ?? null;
  }

  get batch(): AfterburnerBatch | null {
    return this.nozzle?._batch ?? null;
  }

  /**
   * Read the throttle from the flight, or hold it.
   * @param from Reads it, or null to hold it
   * @param throttle What it is now
   */
  follow(from: ThrottleFrom, throttle: number) {
    this._from = from;
    this._throttle = throttle;

    if (this.nozzle) {
      this.nozzle.throttleFrom = from;
      this.nozzle.throttle = throttle;
    }
  }

  setParams(params: AfterburnerParamsInput | undefined) {
    this._params = params;
    this.nozzle?.setParams(params, this._preset);
  }

  updateParams(params: AfterburnerParamsInput) {
    this.setParams({ ...this._params, ...params });
  }

  setOffset(offset: AfterburnerOffset) {
    if (this.object) writeOffset(this.object, offset);
  }

  setDirection(direction: readonly [number, number, number]) {
    this.setOffset({ direction });
  }

  /**
   * Put the nozzle in a batch, as it was last asked for.
   * @param batch The batch
   * @param object The group it sits on
   * @param preset Which look it starts from
   * @returns How to take it out again
   */
  enter(
    batch: AfterburnerBatch,
    object: Group,
    preset: AfterburnerPresetName | AfterburnerPreset | undefined,
  ): () => void {
    this._preset = preset;

    const nozzle = batch.add({
      object,
      preset,
      params: this._params,
      throttle: this._throttle,
      throttleFrom: this._from,
    });

    this.nozzle = nozzle;

    return () => {
      nozzle.remove();
      this.nozzle = null;
    };
  }
}
