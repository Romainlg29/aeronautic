import type { FlightValues } from "@aeronautic/core";
import { PATH_SAMPLES } from "../path/SoundPath";

/** A quantity of turning blades: a number, or read from the flight. */
export type FlownNumber = number | ((values: Readonly<FlightValues>) => number);

/**
 * A quantity kept beside the path's samples, so that a change of it is heard
 * once the sound has crossed the air.
 * @internal
 */
export class FlownValue {
  now: FlownNumber;

  protected readonly _samples = new Float32Array(PATH_SAMPLES);

  constructor(now: FlownNumber) {
    this.now = now;
  }

  /** @hot */
  record(slot: number, values: Readonly<FlightValues>) {
    const { now } = this;

    this._samples[slot] = typeof now === "number" ? now : now(values);
  }

  /** @hot */
  at(slot: number): number {
    return this._samples[slot];
  }

  fillFrom(slot: number) {
    this._samples.fill(this._samples[slot]);
  }
}
