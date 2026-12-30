import type { Vector3Like } from "three";
import {
  DirectionSquare,
  type DirectionSquareContents,
} from "../signature/DirectionSquare";

const { fround } = Math;

/** What an entry holds when all of it is clear */
const CLEAR = 15;

/** Who looks: the pilot, or a sensor. */
export type BlindSpotsSensor = {
  name: string;

  /**
   * Where it looks from, in the aircraft's own frame, nose to -Z and +Y up. The
   * middle of a sensor with several apertures.
   */
  placeMeters: Vector3Like;
};

/** What `readBlindSpots` found in a file. */
export type BlindSpotsContents = DirectionSquareContents & {
  sensors: readonly BlindSpotsSensor[];
};

/**
 * What an aircraft's own airframe hides from its pilot and its sensors. A
 * lookup gives the same bits as the Rust reader, `aeronautic-blind-spots`.
 * @example
 * ```ts
 * import type { BlindSpots } from "@aeronautic/signatures";
 * import type { Vector3 } from "three";
 *
 * // In a frame: state 0, sensor 0, and nothing is allocated
 * export const isWarned = (jet: BlindSpots, toMissile: Vector3) =>
 *   jet.sees(0, 0, toMissile);
 * ```
 */
export class BlindSpots extends DirectionSquare {
  /** The pilot and the sensors it was captured for */
  readonly sensors: readonly BlindSpotsSensor[];

  constructor(contents: BlindSpotsContents) {
    super(
      contents,
      contents.sensors.map((sensor) => sensor.name),
    );
    this.sensors = contents.sensors;
  }

  /**
   * The number of a sensor, for `sees`. Ask once and keep it.
   * @param name The sensor's name, such as `pilot`
   * @returns Its number. A sensor that the file does not have throws
   */
  sensor(name: string): number {
    return this.numberOf(this.layerNames, name, "sensor");
  }

  /**
   * Whether a sensor sees what lies in a direction. Not when the airframe is in
   * the way, nor outside the sensor's field of view.
   * @param state The state's number, from `state`
   * @param sensor The sensor's number, from `sensor`
   * @param toward The way to it in the aircraft's own frame, nose to -Z and +Y
   *   up. Of any length but zero
   * @returns Whether it is seen
   * @hot
   */
  sees(state: number, sensor: number, toward: Vector3Like): boolean {
    return this.clearFraction(state, sensor, toward) >= 0.5;
  }

  /**
   * How much of about a degree around a direction is clear. It is between 0 and
   * 1 only along an edge, and past a part as thin as a canopy's frame.
   * @param state The state's number, from `state`
   * @param sensor The sensor's number, from `sensor`
   * @param toward The way there in the aircraft's own frame, nose to -Z and +Y
   *   up. Of any length but zero
   * @returns From 0, hidden, to 1, clear
   * @hot
   */
  clearFraction(state: number, sensor: number, toward: Vector3Like): number {
    this.seek(state, sensor, toward);

    const { corner, side } = this;
    let clear = fround(this.weightAboveBefore * this.levelOf(corner));

    clear = fround(
      clear + fround(this.weightAboveAfter * this.levelOf(corner + 1)),
    );
    clear = fround(
      clear + fround(this.weightBelowBefore * this.levelOf(corner + side)),
    );
    clear = fround(
      clear + fround(this.weightBelowAfter * this.levelOf(corner + side + 1)),
    );

    return fround(clear / CLEAR);
  }

  /**
   * An entry, two of which share a byte.
   * @hot
   */
  protected levelOf(entry: number): number {
    return (this.entries[entry >> 1] >> ((entry & 1) * 4)) & CLEAR;
  }
}
